import "server-only";
import { and, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { cariler, eticaretMagazalari, eticaretSiparisleri } from "@/db/schema";
import { KullaniciHatasi } from "@/lib/islem";
import { adrestenIl, ilBul } from "@/lib/iller";
import { env } from "@/lib/env";
import { cepTelefonu } from "@/modules/baglanti/tanim";
import { hesapHatasi, kimlikCoz, kullanilabilirHesap } from "@/modules/baglanti/servis";
import { etiketOlustur, gonderiGetir, gonderiIptal, kargoAdi, teslimEdildi, yolaCikti, type GeliverGonderi } from "@/modules/baglanti/servisler/geliver";
import { durumDegistir } from "@/modules/hazirlik/servis";
import { arkaPlanKiracisi } from "@/modules/kiraci/arka-plan";
import { takipAdresi } from "@/lib/kargo-takip";

export { takipAdresi };

export type Vt = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;

/** Kendi kargo sözleşmesiyle gönderilen pazaryeri siparişleri (etiket pazaryerinden alınır) */
export const PAZARYERI_KARGOSU = new Set(["trendyol", "hepsiburada", "n11"]);

/** Siparişin teslimat bilgisinden Geliver alıcısı; eksik bilgide anlaşılır hata */
export function aliciBilgisi(t: { ad: string; telefon: string | null; eposta?: string | null; adres: string; il: string | null; ilce: string | null; postaKodu?: string | null }) {
  let il = ilBul(t.il);
  let ilce = t.ilce?.trim() || null;
  if (!il && t.ilce) {
    // il ve ilçe yer değiştirmiş olabilir
    il = ilBul(t.ilce);
    ilce = il ? t.il?.trim() || null : ilce;
  }
  if (!il || !ilce) {
    const a = adrestenIl(t.adres);
    if (a) {
      il ??= a.il;
      ilce ??= a.ilce;
    }
  }
  if (!il) throw new KullaniciHatasi("Teslimat ili okunamadı; siparişteki adresi kontrol edin.");
  if (!ilce || ilce.toLocaleLowerCase("tr-TR") === il.ad.toLocaleLowerCase("tr-TR")) {
    // Büyükşehirlerde ilçe şart; adres yine de denenir (Geliver merkez ilçeyi kabul eder)
    ilce = ilce ?? "Merkez";
  }
  const tel = cepTelefonu(t.telefon);
  if (!tel) throw new KullaniciHatasi("Alıcının cep telefonu yok ya da geçersiz; kargo firması telefon ister.");
  if (t.adres.trim().length < 5) throw new KullaniciHatasi("Teslimat adresi eksik.");
  return { ad: t.ad || "Alıcı", telefon: `+90${tel}`, eposta: t.eposta ?? null, adres: t.adres, ilAdi: il.ad, ilKodu: il.kod, ilce, postaKodu: t.postaKodu ?? null };
}

/**
 * Seçilen siparişler için Geliver'den etiket alır (sırayla). Her siparişe kargo firması, takip/barkod no,
 * etiket ve takip bağlantısı yazılır. Hazırlık durumu değişmez; kargo teslim alınca otomatik "kargolandı" olur.
 */
export async function etiketAl(vt: Vt, siparisIdleri: string[], paket?: { kg?: number }) {
  if (siparisIdleri.length === 0) throw new KullaniciHatasi("Sipariş seçin.");
  if (siparisIdleri.length > 30) throw new KullaniciHatasi("Bir seferde en fazla 30 etiket alınabilir.");
  const hesap = await vt((tx) => kullanilabilirHesap(tx, "geliver", "kargo"));
  if (!hesap) throw new KullaniciHatasi("Kargo entegrasyonu bağlı değil: Eklentiler → Kargo Entegrasyonu'ndan Geliver hesabınızı bağlayın.");
  const kimlik = kimlikCoz(hesap);
  const ayar = hesap.ayarlar as { gondericiAdresId?: string };
  const kg = paket?.kg ?? Number(kimlik.kg || 1);

  const liste = await vt((tx) =>
    tx
      .select({ s: eticaretSiparisleri, platform: eticaretMagazalari.platform, site: eticaretMagazalari.siteUrl, cTel: cariler.telefon, cAdres: cariler.adres, cIl: cariler.il, cIlce: cariler.ilce, cUnvan: cariler.unvan, cEposta: cariler.eposta })
      .from(eticaretSiparisleri)
      .innerJoin(eticaretMagazalari, eq(eticaretMagazalari.id, eticaretSiparisleri.magazaId))
      .leftJoin(cariler, eq(cariler.id, eticaretSiparisleri.cariId))
      .where(inArray(eticaretSiparisleri.id, siparisIdleri)),
  );
  const sonuclar: { id: string; no: string | null; ok: boolean; mesaj: string }[] = [];
  for (const { s, platform, site, ...c } of liste) {
    const no = s.uzakNo;
    try {
      if (PAZARYERI_KARGOSU.has(platform)) throw new KullaniciHatasi("Pazaryeri siparişinin kargo etiketi pazaryerinin panelinden alınır.");
      if (s.durum !== "aktarildi") throw new KullaniciHatasi("Ürünleri eşleşmemiş sipariş.");
      if (s.hazirlik === "kargolandi") throw new KullaniciHatasi("Sipariş zaten kargoya verilmiş.");
      if (s.kargoGonderiId) throw new KullaniciHatasi("Bu siparişin etiketi zaten alınmış.");
      const t = s.teslimat ?? { ad: c.cUnvan ?? s.musteri ?? "", telefon: c.cTel, eposta: c.cEposta, adres: c.cAdres ?? "", il: c.cIl, ilce: c.cIlce };
      const alici = aliciBilgisi({ ...t, telefon: t.telefon || c.cTel });
      const { gonderi, teklif } = await etiketOlustur(kimlik, {
        test: kimlik.ortam === "test",
        gondericiAdresId: ayar.gondericiAdresId,
        alici,
        paket: { kg, en: 20, boy: 30, yukseklik: 10 },
        siparis: { no: no ?? s.id.slice(0, 8), tutarTl: s.toplamKurus / 100, kaynak: site || env().APP_URL },
        tercih: kimlik.tercih || "en_ucuz",
      });
      await vt((tx) => kargoBilgisiYaz(tx, s.id, gonderi, Math.round(Number(teklif.totalAmount ?? teklif.amount ?? 0) * 100) || null));
      sonuclar.push({ id: s.id, no, ok: true, mesaj: `${kargoAdi(gonderi.providerCode ?? teklif.providerCode)} · ${gonderi.trackingNumber || gonderi.barcode || "barkod bekleniyor"}` });
    } catch (e) {
      const mesaj = (e as Error).message;
      sonuclar.push({ id: s.id, no, ok: false, mesaj });
      if (!(e instanceof KullaniciHatasi)) await hesapHatasi(vt, hesap.id, mesaj).catch(() => undefined);
    }
  }
  return sonuclar;
}

async function kargoBilgisiYaz(tx: Tx, siparisId: string, g: GeliverGonderi, ucretKurus?: number | null) {
  await tx
    .update(eticaretSiparisleri)
    .set({
      kargoGonderiId: g.id,
      kargoFirmasi: kargoAdi(g.providerCode),
      takipNo: g.trackingNumber || g.barcode || null,
      kargoEtiketUrl: g.labelURL ?? null,
      kargoTakipUrl: g.trackingUrl ?? null,
      kargoDurum: g.trackingStatus?.trackingStatusCode ?? g.statusCode ?? null,
      ...(ucretKurus !== undefined ? { kargoUcretKurus: ucretKurus } : {}),
    })
    .where(eq(eticaretSiparisleri.id, siparisId));
}

/** Etiketi iptal eder (kargo teslim almadıysa); sipariş yeniden etiketlenebilir */
export async function etiketIptal(vt: Vt, siparisId: string) {
  const hesap = await vt((tx) => kullanilabilirHesap(tx, "geliver", "kargo"));
  if (!hesap) throw new KullaniciHatasi("Kargo entegrasyonu bağlı değil.");
  const [s] = await vt((tx) => tx.select().from(eticaretSiparisleri).where(eq(eticaretSiparisleri.id, siparisId)));
  if (!s?.kargoGonderiId) throw new KullaniciHatasi("Siparişin etiketi yok.");
  if (s.hazirlik === "kargolandi") throw new KullaniciHatasi("Kargo gönderiyi teslim almış; iptal kargo firmasından yapılmalı.");
  await gonderiIptal(kimlikCoz(hesap), s.kargoGonderiId);
  await vt((tx) =>
    tx
      .update(eticaretSiparisleri)
      .set({ kargoGonderiId: null, kargoEtiketUrl: null, kargoTakipUrl: null, kargoDurum: null, kargoUcretKurus: null, takipNo: null, kargoFirmasi: null })
      .where(eq(eticaretSiparisleri.id, siparisId)),
  );
}

/**
 * Etiketli gönderilerin durumunu Geliver'den yeniler (5 dakikada bir). Kargo gönderiyi teslim alınca sipariş
 * "kargoya verildi" olur ve müşteriye takip mesajı gider (SMS/WhatsApp bağlıysa).
 */
export async function takipleriGuncelle(vt: Vt, firmaId: string, enFazla = 40) {
  const hesap = await vt((tx) => kullanilabilirHesap(tx, "geliver", "kargo"));
  if (!hesap) return { guncellenen: 0, kargolanan: 0 };
  const kimlik = kimlikCoz(hesap);
  const liste = await vt((tx) =>
    tx
      .select({ id: eticaretSiparisleri.id, gonderi: eticaretSiparisleri.kargoGonderiId, hazirlik: eticaretSiparisleri.hazirlik })
      .from(eticaretSiparisleri)
      .where(
        and(
          isNotNull(eticaretSiparisleri.kargoGonderiId),
          sql`coalesce(${eticaretSiparisleri.kargoDurum}, '') not in ('DELIVERED', 'RETURNED', 'CANCELLED')`,
          sql`${eticaretSiparisleri.updatedAt} > now() - interval '30 days'`,
        ),
      )
      .orderBy(eticaretSiparisleri.updatedAt)
      .limit(enFazla),
  );
  let guncellenen = 0;
  let kargolanan = 0;
  for (const s of liste) {
    let g: GeliverGonderi;
    try {
      g = await gonderiGetir(kimlik, s.gonderi!);
    } catch (e) {
      await hesapHatasi(vt, hesap.id, `Kargo takibi: ${(e as Error).message}`).catch(() => undefined);
      break;
    }
    await vt(async (tx) => {
      await kargoBilgisiYaz(tx, s.id, g);
      guncellenen++;
      if ((yolaCikti(g) || teslimEdildi(g)) && s.hazirlik !== "kargolandi") {
        const k = await arkaPlanKiracisi(tx, firmaId, null);
        await durumDegistir(tx, k, [s.id], "kargolandi");
        kargolanan++;
      }
    });
  }
  if (liste.length) await hesapHatasi(vt, hesap.id, null).catch(() => undefined);
  return { guncellenen, kargolanan };
}

/** Hazırlık ekranı için: kargo eklentisi bağlı mı ve etiketlenebilir platformlar */
export async function kargoDurumu(tx: Tx) {
  const h = await kullanilabilirHesap(tx, "geliver", "kargo");
  return { bagli: !!h, test: h ? kimlikCoz(h).ortam === "test" : false };
}

/** Sipariş satırında gösterilecek kargo bağlantıları */
export async function siparisKargolari(tx: Tx, idler: string[]) {
  if (idler.length === 0) return new Map<string, { etiket: string | null; takip: string | null; durum: string | null; gonderi: string | null }>();
  const r = await tx
    .select({ id: eticaretSiparisleri.id, etiket: eticaretSiparisleri.kargoEtiketUrl, takip: eticaretSiparisleri.kargoTakipUrl, durum: eticaretSiparisleri.kargoDurum, gonderi: eticaretSiparisleri.kargoGonderiId, firma: eticaretSiparisleri.kargoFirmasi, takipNo: eticaretSiparisleri.takipNo })
    .from(eticaretSiparisleri)
    .where(and(inArray(eticaretSiparisleri.id, idler), ne(eticaretSiparisleri.durum, "hata")));
  return new Map(r.map((x) => [x.id, { etiket: x.etiket, takip: x.takip ?? takipAdresi(x.firma, x.takipNo), durum: x.durum, gonderi: x.gonderi }]));
}
