import "server-only";
import { and, asc, count, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Tx } from "@/db";
import { cariHareketler, cariler, kasaHareketleri, kasaHesaplari, tahsilatOdemeler } from "@/db/schema";
import type { OlayToplayici } from "@/eklentiler/olaylar";
import type { Kiraci } from "@/modules/kiraci/baglam";
import { bugunIso, gunFarki } from "@/lib/tarih";
import type { cariSemasi, tahsilatSemasi } from "./sema";

export class CariHatasi extends Error {
  constructor(m: string) {
    super(m);
    this.name = "CariHatasi";
  }
}

type B = Pick<Kiraci, "firma" | "kullanici">;

const bakiye = sql<number>`coalesce((select sum(h.borc_kurus) - sum(h.alacak_kurus) from erp.cari_hareketler h where h.cari_id = "cariler"."id"), 0)::bigint`;

export async function cariListesi(
  tx: Tx,
  p: { arama?: string; tip?: string; sayfa?: number; sayfaBoyutu?: number } = {},
) {
  const boyut = Math.min(p.sayfaBoyutu ?? 50, 500);
  const sayfa = Math.max(1, p.sayfa ?? 1);
  const kosul = [isNull(cariler.deletedAt)];
  if (p.arama) {
    const a = `%${p.arama.trim()}%`;
    kosul.push(or(ilike(cariler.unvan, a), ilike(cariler.kod, a), ilike(cariler.vergiNo, a), ilike(cariler.telefon, a))!);
  }
  if (p.tip === "musteri") kosul.push(sql`${cariler.tip} in ('musteri','her_ikisi')`);
  if (p.tip === "tedarikci") kosul.push(sql`${cariler.tip} in ('tedarikci','her_ikisi')`);
  const where = and(...kosul);
  const [satirlar, [t]] = await Promise.all([
    tx
      .select({
        id: cariler.id,
        kod: cariler.kod,
        unvan: cariler.unvan,
        tip: cariler.tip,
        telefon: cariler.telefon,
        eposta: cariler.eposta,
        vergiNo: cariler.vergiNo,
        riskLimitiKurus: cariler.riskLimitiKurus,
        bakiyeKurus: bakiye,
      })
      .from(cariler)
      .where(where)
      .orderBy(asc(cariler.unvan))
      .limit(boyut)
      .offset((sayfa - 1) * boyut),
    tx.select({ n: count() }).from(cariler).where(where),
  ]);
  return { satirlar: satirlar.map((s) => ({ ...s, bakiyeKurus: Number(s.bakiyeKurus) })), toplam: t?.n ?? 0, sayfa, boyut };
}

export async function cariGetir(tx: Tx, id: string) {
  const [c] = await tx
    .select({ cari: cariler, bakiyeKurus: bakiye })
    .from(cariler)
    .where(and(eq(cariler.id, id), isNull(cariler.deletedAt)))
    .limit(1);
  return c ? { ...c.cari, bakiyeKurus: Number(c.bakiyeKurus) } : null;
}

async function yeniCariKodu(tx: Tx): Promise<string> {
  const [r] = await tx
    .select({ m: sql<string>`max(substring(${cariler.kod} from '^C(\\d+)$')::int)` })
    .from(cariler);
  const n = Number(r?.m ?? 0) + 1;
  return `C${String(n).padStart(5, "0")}`;
}

export async function cariKaydet(tx: Tx, k: B, g: z.output<typeof cariSemasi>, olay?: OlayToplayici) {
  const kod = g.kod ?? (g.id ? undefined : await yeniCariKodu(tx));
  const ayni = kod
    ? await tx
        .select({ id: cariler.id })
        .from(cariler)
        .where(and(eq(cariler.kod, kod), isNull(cariler.deletedAt), g.id ? sql`${cariler.id} <> ${g.id}` : sql`true`))
        .limit(1)
    : [];
  if (ayni[0]) throw new CariHatasi("Bu cari kodu kullanılıyor");

  const tcMi = g.vergiNo?.length === 11;
  const degerler = {
    tip: g.tip,
    unvan: g.unvan,
    vergiNo: tcMi ? null : g.vergiNo,
    tcKimlikNo: tcMi ? g.vergiNo : null,
    vergiDairesi: g.vergiDairesi,
    adres: g.adres,
    il: g.il,
    ilce: g.ilce,
    telefon: g.telefon,
    eposta: g.eposta,
    riskLimitiKurus: g.riskLimiti ?? null,
    vadeGun: g.vadeGun,
    notlar: g.notlar,
    ...(kod ? { kod } : {}),
  };
  if (g.id) {
    const [c] = await tx
      .update(cariler)
      .set(degerler)
      .where(and(eq(cariler.id, g.id), eq(cariler.firmaId, k.firma.id), isNull(cariler.deletedAt)))
      .returning({ id: cariler.id });
    if (!c) throw new CariHatasi("Cari bulunamadı");
    return c.id;
  }
  const [c] = await tx
    .insert(cariler)
    .values({ ...degerler, kod: kod!, firmaId: k.firma.id })
    .returning({ id: cariler.id });
  await olay?.yay(tx, "cari.olusturuldu", { cariId: c!.id, unvan: g.unvan });
  return c!.id;
}

export async function cariSil(tx: Tx, k: B, id: string) {
  const c = await cariGetir(tx, id);
  if (!c) throw new CariHatasi("Cari bulunamadı");
  if (c.bakiyeKurus !== 0) throw new CariHatasi("Bakiyesi sıfır olmayan cari silinemez");
  await tx.update(cariler).set({ deletedAt: new Date() }).where(and(eq(cariler.id, id), eq(cariler.firmaId, k.firma.id)));
}

export async function cariHareketListesi(tx: Tx, cariId: string) {
  const satirlar = await tx
    .select()
    .from(cariHareketler)
    .where(eq(cariHareketler.cariId, cariId))
    .orderBy(asc(cariHareketler.tarih), asc(cariHareketler.createdAt));
  let yuruyen = 0;
  return satirlar.map((s) => {
    yuruyen += s.borcKurus - s.alacakKurus;
    return { ...s, bakiyeKurus: yuruyen };
  });
}

/** Risk limiti kontrolü (satış öncesi). Aşılıyorsa hata mesajı döner. */
export async function riskKontrol(tx: Tx, cariId: string, ekTutarKurus: number): Promise<string | null> {
  const c = await cariGetir(tx, cariId);
  if (!c || c.riskLimitiKurus === null) return null;
  if (c.bakiyeKurus + ekTutarKurus > c.riskLimitiKurus) {
    return `${c.unvan} risk limitini aşıyor (limit: ${(c.riskLimitiKurus / 100).toLocaleString("tr-TR")} ₺)`;
  }
  return null;
}

/**
 * Tahsilat (müşteriden para aldık → cari alacaklanır) veya
 * ödeme (tedarikçiye ödedik → cari borçlanır).
 * Kasa/banka hesabı seçildiyse kasa hareketi de yazılır.
 */
export async function tahsilatOdemeKaydet(
  tx: Tx,
  k: B,
  g: z.output<typeof tahsilatSemasi>,
  olay?: OlayToplayici,
  /** POS gibi bir belgeye bağlı tahsilatlarda: belge iptalinde ters kayıt için */
  belgeId?: string,
) {
  const c = await cariGetir(tx, g.cariId);
  if (!c) throw new CariHatasi("Cari bulunamadı");
  if (g.yontem === "cek" && !g.cekNo) throw new CariHatasi("Çek numarası girin");

  if (g.kasaHesapId) {
    const [h] = await tx
      .select({ id: kasaHesaplari.id })
      .from(kasaHesaplari)
      .where(and(eq(kasaHesaplari.id, g.kasaHesapId), isNull(kasaHesaplari.deletedAt)));
    if (!h) throw new CariHatasi("Kasa/banka hesabı bulunamadı");
  }

  const [t] = await tx
    .insert(tahsilatOdemeler)
    .values({
      firmaId: k.firma.id,
      cariId: g.cariId,
      yon: g.yon,
      yontem: g.yontem,
      tutarKurus: g.tutar,
      tarih: g.tarih,
      kasaHesapId: g.kasaHesapId,
      cekNo: g.cekNo,
      cekVade: g.cekVade,
      aciklama: g.aciklama,
      kullaniciId: k.kullanici.id,
    })
    .returning({ id: tahsilatOdemeler.id });

  const yontemAd = { nakit: "Nakit", havale: "Havale/EFT", kredi_karti: "Kredi kartı", cek: "Çek" }[g.yontem];
  await tx.insert(cariHareketler).values({
    firmaId: k.firma.id,
    cariId: g.cariId,
    tip: g.yon,
    tarih: g.tarih,
    borcKurus: g.yon === "odeme" ? g.tutar : 0,
    alacakKurus: g.yon === "tahsilat" ? g.tutar : 0,
    tahsilatOdemeId: t!.id,
    belgeId: belgeId ?? null,
    aciklama: g.aciklama ?? `${yontemAd} ${g.yon === "tahsilat" ? "tahsilat" : "ödeme"}`,
    kullaniciId: k.kullanici.id,
  });

  if (g.kasaHesapId) {
    await tx.insert(kasaHareketleri).values({
      firmaId: k.firma.id,
      hesapId: g.kasaHesapId,
      tarih: g.tarih,
      tutarKurus: g.yon === "tahsilat" ? g.tutar : -g.tutar,
      kaynakTip: belgeId ? "pos" : g.yon,
      kaynakId: belgeId ?? t!.id,
      aciklama: `${c.unvan} — ${yontemAd}`,
      kullaniciId: k.kullanici.id,
    });
  }
  await olay?.yay(tx, "tahsilat.kaydedildi", { id: t!.id, cariId: g.cariId, yon: g.yon, tutarKurus: g.tutar });
  return t!.id;
}

export async function sonTahsilatlar(tx: Tx, limit = 50) {
  return tx
    .select({
      id: tahsilatOdemeler.id,
      tarih: tahsilatOdemeler.tarih,
      yon: tahsilatOdemeler.yon,
      yontem: tahsilatOdemeler.yontem,
      tutarKurus: tahsilatOdemeler.tutarKurus,
      cari: cariler.unvan,
      cariId: cariler.id,
    })
    .from(tahsilatOdemeler)
    .innerJoin(cariler, eq(cariler.id, tahsilatOdemeler.cariId))
    .where(isNull(tahsilatOdemeler.deletedAt))
    .orderBy(desc(tahsilatOdemeler.tarih), desc(tahsilatOdemeler.createdAt))
    .limit(limit);
}

export type YaslandirmaSatiri = {
  cariId: string;
  unvan: string;
  eposta: string | null;
  vadesiGelmemis: number;
  g0_30: number;
  g31_60: number;
  g61_90: number;
  g90_ustu: number;
  toplam: number;
  enEskiVade: string | null;
};

/**
 * Alacak yaşlandırma (FIFO): müşterinin ödemeleri en eski borçlarını kapatır,
 * kalan açık borçlar vade tarihine göre gün aralıklarına dağıtılır.
 */
export async function yaslandirma(tx: Tx, bugun = bugunIso()): Promise<YaslandirmaSatiri[]> {
  const satirlar = await tx
    .select({
      cariId: cariHareketler.cariId,
      unvan: cariler.unvan,
      eposta: cariler.eposta,
      tarih: cariHareketler.tarih,
      vade: cariHareketler.vadeTarihi,
      borc: cariHareketler.borcKurus,
      alacak: cariHareketler.alacakKurus,
    })
    .from(cariHareketler)
    .innerJoin(cariler, eq(cariler.id, cariHareketler.cariId))
    .where(and(isNull(cariler.deletedAt), sql`${cariler.tip} in ('musteri','her_ikisi')`))
    .orderBy(asc(cariHareketler.cariId), asc(sql`coalesce(${cariHareketler.vadeTarihi}, ${cariHareketler.tarih})`));

  const gruplar = new Map<string, typeof satirlar>();
  for (const s of satirlar) {
    const g = gruplar.get(s.cariId) ?? [];
    g.push(s);
    gruplar.set(s.cariId, g);
  }

  const sonuc: YaslandirmaSatiri[] = [];
  for (const [cariId, hareketler] of gruplar) {
    let odenen = hareketler.reduce((a, h) => a + h.alacak, 0);
    const acik: { vade: string; tutar: number }[] = [];
    for (const h of hareketler) {
      if (h.borc <= 0) continue;
      const kapanan = Math.min(odenen, h.borc);
      odenen -= kapanan;
      const kalan = h.borc - kapanan;
      if (kalan > 0) acik.push({ vade: h.vade ?? h.tarih, tutar: kalan });
    }
    if (acik.length === 0) continue;
    const r: YaslandirmaSatiri = {
      cariId,
      unvan: hareketler[0]!.unvan,
      eposta: hareketler[0]!.eposta,
      vadesiGelmemis: 0,
      g0_30: 0,
      g31_60: 0,
      g61_90: 0,
      g90_ustu: 0,
      toplam: 0,
      enEskiVade: null,
    };
    for (const a of acik) {
      const gecen = gunFarki(a.vade, bugun);
      if (gecen <= 0) r.vadesiGelmemis += a.tutar;
      else {
        if (!r.enEskiVade || a.vade < r.enEskiVade) r.enEskiVade = a.vade;
        if (gecen <= 30) r.g0_30 += a.tutar;
        else if (gecen <= 60) r.g31_60 += a.tutar;
        else if (gecen <= 90) r.g61_90 += a.tutar;
        else r.g90_ustu += a.tutar;
      }
      r.toplam += a.tutar;
    }
    sonuc.push(r);
  }
  return sonuc.sort((a, b) => b.toplam - a.toplam);
}
