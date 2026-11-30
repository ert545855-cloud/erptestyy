import "server-only";
import { createHmac } from "node:crypto";
import { and, desc, eq, gt, gte, isNotNull, isNull, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { cariler, eticaretSiparisleri, firmalar, kasaHesaplari, mesajlar, odemeLinkleri } from "@/db/schema";
import { arkaPlanKiracisi } from "@/modules/kiraci/arka-plan";
import { env } from "@/lib/env";
import { KullaniciHatasi } from "@/lib/islem";
import { tl } from "@/lib/para";
import { sha256 } from "@/lib/sifreleme";
import { bugunIso, gunFarki, tarihYazi } from "@/lib/tarih";
import { tahsilatOdemeKaydet, yaslandirma } from "@/modules/cari/servis";
import { kullanilabilirHesap } from "@/modules/baglanti/servis";
import { mesajKuyrugaEkle } from "@/modules/mesaj/servis";

/**
 * Ödeme bağlantısı anahtarı bağlantı kimliğinden türetilir (HMAC): veritabanında yalnız özeti durur, ama
 * hatırlatmalarda aynı bağlantı yeniden üretilebilir.
 */
export function odemeAnahtari(linkId: string): string {
  return createHmac("sha256", env().ENCRYPTION_KEY).update(`odeme:${linkId}`).digest("base64url").slice(0, 32);
}
export const odemeAdresi = (linkId: string) => `${env().APP_URL.replace(/\/$/, "")}/odeme/${odemeAnahtari(linkId)}`;
export const anahtarOzeti = (anahtar: string) => sha256(`odeme:${anahtar}`);

/** Online tahsilat (iyzico) bağlı mı? */
export const onlineTahsilatVar = (tx: Tx) => kullanilabilirHesap(tx, "iyzico", "tahsilat_hatirlatma").then(Boolean);

/**
 * Cari için ödeme bağlantısı açar. Aynı tutarda süresi dolmamış açık bağlantı varsa onu döndürür.
 */
export async function odemeLinkiOlustur(
  tx: Tx,
  p: { firmaId: string; kullaniciId: string | null; cariId: string; tutarKurus: number; aciklama?: string | null; gun?: number },
): Promise<{ id: string; url: string; yeni: boolean }> {
  if (p.tutarKurus < 100) throw new KullaniciHatasi("Ödeme bağlantısı en az 1 TL olmalı.");
  if (p.tutarKurus > 10_000_000_00) throw new KullaniciHatasi("Tutar çok yüksek.");
  if (!(await onlineTahsilatVar(tx))) throw new KullaniciHatasi("Online tahsilat bağlı değil. Eklentiler → Tahsilat Hatırlatma → iyzico bağlantısını kurun.");
  const [c] = await tx.select({ id: cariler.id }).from(cariler).where(eq(cariler.id, p.cariId));
  if (!c) throw new KullaniciHatasi("Cari bulunamadı.");
  const [acik] = await tx
    .select({ id: odemeLinkleri.id })
    .from(odemeLinkleri)
    .where(and(eq(odemeLinkleri.cariId, p.cariId), eq(odemeLinkleri.durum, "bekliyor"), eq(odemeLinkleri.tutarKurus, p.tutarKurus), gt(odemeLinkleri.sonGecerlilik, sql`now() + interval '2 days'`)))
    .orderBy(desc(odemeLinkleri.createdAt))
    .limit(1);
  if (acik) return { id: acik.id, url: odemeAdresi(acik.id), yeni: false };
  const id = crypto.randomUUID();
  await tx.insert(odemeLinkleri).values({
    id,
    firmaId: p.firmaId,
    cariId: p.cariId,
    tutarKurus: p.tutarKurus,
    aciklama: p.aciklama ?? null,
    anahtarOzeti: anahtarOzeti(odemeAnahtari(id)),
    sonGecerlilik: new Date(Date.now() + (p.gun ?? 14) * 86_400_000),
    kullaniciId: p.kullaniciId,
  });
  return { id, url: odemeAdresi(id), yeni: true };
}

export async function cariOdemeLinkleri(tx: Tx, cariId: string) {
  const r = await tx.select().from(odemeLinkleri).where(eq(odemeLinkleri.cariId, cariId)).orderBy(desc(odemeLinkleri.createdAt)).limit(20);
  return r.map((l) => ({ ...l, url: odemeAdresi(l.id), suresiDoldu: l.durum === "bekliyor" && l.sonGecerlilik < new Date() }));
}

export async function odemeLinkiIptal(tx: Tx, id: string) {
  await tx.update(odemeLinkleri).set({ durum: "iptal" }).where(and(eq(odemeLinkleri.id, id), eq(odemeLinkleri.durum, "bekliyor")));
}

/** Hatırlatma metni (SMS/WhatsApp) */
export function hatirlatmaMetni(p: { firma: string; cari: string; tutar: number; vade: string; url: string | null }) {
  return `Sayın ${p.cari}, ${p.firma} firmasına ${tl(p.tutar)} tutarında vadesi geçmiş bakiyeniz bulunmaktadır (en eski vade ${tarihYazi(p.vade)}).${p.url ? ` Kartla ödemek için: ${p.url}` : ""} Ödediyseniz dikkate almayınız.`;
}

export type HatirlatmaAyari = { gecikmeGun: number; tekrarGun: number; altLimitKurus: number; mesaj: boolean; odemeLinki: boolean };

/**
 * Vadesi geçmiş alacaklar için hatırlatma adayları. Pazaryeri/web siparişlerinden açılan cariler hariçtir
 * (onların ödemesini kanal yapar). Son tekrarGun içinde mesaj gönderilmiş cariler atlanır.
 */
export async function hatirlatmaAdaylari(tx: Tx, a: HatirlatmaAyari, bugun = bugunIso()) {
  const kanalCarileri = new Set(
    (await tx.selectDistinct({ c: eticaretSiparisleri.cariId }).from(eticaretSiparisleri).where(isNotNull(eticaretSiparisleri.cariId))).map((x) => x.c!),
  );
  const yakinMesaj = new Set(
    (
      await tx
        .selectDistinct({ c: mesajlar.cariId })
        .from(mesajlar)
        .where(and(eq(mesajlar.kaynak, "tahsilat"), gte(mesajlar.createdAt, sql`now() - make_interval(days => ${a.tekrarGun})`)))
    ).map((x) => x.c),
  );
  const liste = await yaslandirma(tx, bugun);
  const sonuc: { cariId: string; unvan: string; eposta: string | null; gecmis: number; enEskiVade: string; mesajAtilabilir: boolean }[] = [];
  for (const c of liste) {
    const gecmis = c.g0_30 + c.g31_60 + c.g61_90 + c.g90_ustu;
    if (!c.enEskiVade || gecmis < a.altLimitKurus || kanalCarileri.has(c.cariId)) continue;
    if (gunFarki(c.enEskiVade, bugun) < a.gecikmeGun) continue;
    sonuc.push({ cariId: c.cariId, unvan: c.unvan, eposta: c.eposta, gecmis, enEskiVade: c.enEskiVade, mesajAtilabilir: !yakinMesaj.has(c.cariId) });
  }
  return sonuc;
}

/** SMS/WhatsApp ile hatırlatma (ödeme bağlantılı); kuyruğa yazar. Döndürür: gönderilen sayısı */
export async function mesajlaHatirlat(tx: Tx, p: { firmaId: string; kullaniciId: string | null; ayar: HatirlatmaAyari }) {
  if (!p.ayar.mesaj) return 0;
  const [f] = await tx.select({ ad: firmalar.ad }).from(firmalar).where(eq(firmalar.id, p.firmaId));
  const odemeAcik = p.ayar.odemeLinki && (await onlineTahsilatVar(tx));
  let n = 0;
  for (const c of await hatirlatmaAdaylari(tx, p.ayar)) {
    if (!c.mesajAtilabilir) continue;
    const [cari] = await tx.select({ telefon: cariler.telefon }).from(cariler).where(eq(cariler.id, c.cariId));
    if (!cari?.telefon) continue;
    const link = odemeAcik ? await odemeLinkiOlustur(tx, { firmaId: p.firmaId, kullaniciId: p.kullaniciId, cariId: c.cariId, tutarKurus: c.gecmis, aciklama: "Vadesi geçmiş bakiye" }) : null;
    const id = await mesajKuyrugaEkle(tx, {
      firmaId: p.firmaId,
      kanal: "otomatik",
      alici: cari.telefon,
      metin: hatirlatmaMetni({ firma: f?.ad ?? "", cari: c.unvan, tutar: c.gecmis, vade: c.enEskiVade, url: link?.url ?? null }),
      kaynak: "tahsilat",
      cariId: c.cariId,
      kullaniciId: p.kullaniciId,
    });
    if (id) n++;
  }
  return n;
}

/**
 * Doğrulanmış iyzico ödemesini işler (kiracı transaction'ı içinde): bağlantı kilitlenir, hâlâ bekliyorsa cariye
 * kredi kartı tahsilatı yazılır (varsa POS hesabına), bağlantı "ödendi" olur. Aynı ödeme iki kez işlenmez.
 */
export async function odemeyiIsle(tx: Tx, linkId: string, odemeId: string | null): Promise<"islendi" | "zaten"> {
  const [l] = (await tx.execute(sql`select * from erp.odeme_linkleri where id = ${linkId} for update`)) as unknown as {
    id: string;
    firma_id: string;
    cari_id: string;
    tutar_kurus: number;
    durum: string;
    kullanici_id: string | null;
    aciklama: string | null;
  }[];
  if (!l) throw new Error("Ödeme bağlantısı bulunamadı");
  if (l.durum === "odendi") return "zaten";
  const k = await arkaPlanKiracisi(tx, l.firma_id, l.kullanici_id);
  const [pos] = await tx
    .select({ id: kasaHesaplari.id })
    .from(kasaHesaplari)
    .where(and(eq(kasaHesaplari.tip, "pos"), eq(kasaHesaplari.aktif, true), isNull(kasaHesaplari.deletedAt)))
    .limit(1);
  const tahsilatId = await tahsilatOdemeKaydet(tx, k, {
    cariId: l.cari_id,
    yon: "tahsilat",
    yontem: "kredi_karti",
    tutar: l.tutar_kurus,
    tarih: bugunIso(),
    kasaHesapId: pos?.id ?? null,
    cekNo: null,
    cekVade: null,
    aciklama: `iyzico online ödeme${odemeId ? ` #${odemeId}` : ""}${l.aciklama ? ` · ${l.aciklama}` : ""}`.slice(0, 500),
  });
  await tx.update(odemeLinkleri).set({ durum: "odendi", odemeId, tahsilatId, odendiAt: new Date() }).where(eq(odemeLinkleri.id, l.id));
  return "islendi";
}
