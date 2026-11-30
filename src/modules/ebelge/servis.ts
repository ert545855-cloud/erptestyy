import "server-only";
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import type { Tx } from "@/db";
import { belgeler, cariler, eBelgeler, firmalar } from "@/db/schema";
import { KullaniciHatasi } from "@/lib/islem";
import { hesapHatasi, kimlikCoz, kullanilabilirHesap, type Vt } from "@/modules/baglanti/servis";
import type { KimlikDegerleri } from "@/modules/baglanti/tanim";
import { efaturaGonder, earsivGonder, mukellefSorgula } from "@/modules/baglanti/servisler/nilvera";
import { belgeDetay } from "@/modules/satis/servis";

/** ERP birimi → UN/ECE birim kodu (GİB) */
const BIRIM: Record<string, string> = {
  ADET: "C62",
  AD: "C62",
  KG: "KGM",
  GR: "GRM",
  G: "GRM",
  LT: "LTR",
  L: "LTR",
  ML: "MLT",
  M: "MTR",
  MT: "MTR",
  CM: "CMT",
  M2: "MTK",
  M3: "MTQ",
  KUTU: "BX",
  KOLI: "CT",
  PAKET: "PA",
  CIFT: "PR",
  TAKIM: "SET",
  SAAT: "HUR",
  GUN: "DAY",
  AY: "MON",
};
const birimKodu = (b: string) =>
  BIRIM[
    b
      .toLocaleUpperCase("tr")
      .replace(/[²]/g, "2")
      .replace(/[³]/g, "3")
      .replace(/İ/g, "I")
      .replace(/Ç/g, "C")
      .replace(/Ü/g, "U")
      .replace(/Ö/g, "O")
      .replace(/Ş/g, "S")
      .replace(/Ğ/g, "G")
      .replace(/[^A-Z0-9]/g, "")
  ] ?? "C62";

const tl = (kurus: number) => Math.round(kurus) / 100;

type Detay = NonNullable<Awaited<ReturnType<typeof belgeDetay>>>;
type Firma = typeof firmalar.$inferSelect;

/** ERP satış faturasından Nilvera fatura modeli (e-Arşiv ve e-Fatura ortak alanlar) */
export function faturaModeli(d: Detay, firma: Firma, k: KimlikDegerleri, tur: "efatura" | "earsiv", simdi = new Date()) {
  if (d.satirlar.some((s) => s.kdvOrani === 0)) {
    throw new KullaniciHatasi("KDV %0 satırlar için GİB istisna kodu gerekir; bu faturayı Nilvera portalından kesin ya da KDV oranını düzeltin.");
  }
  const c = d.cari;
  if (!c) throw new KullaniciHatasi("Faturada cari yok.");
  if (!firma.vergiNo) throw new KullaniciHatasi("Firma vergi numarası tanımlı değil (Ayarlar → Firma bilgileri).");
  const kdvOran: Record<number, number> = {};
  const satirlar = d.satirlar.map((s, i) => {
    const miktar = Number(s.miktar);
    const brut = Math.round(miktar * s.birimFiyatKurus);
    kdvOran[s.kdvOrani] = (kdvOran[s.kdvOrani] ?? 0) + s.kdvTutariKurus;
    return {
      Index: String(i + 1),
      Name: s.aciklama.slice(0, 250),
      Quantity: miktar,
      UnitType: birimKodu(s.birim),
      Price: tl(s.birimFiyatKurus),
      AllowanceTotal: tl(brut - s.tutarKurus),
      KDVPercent: s.kdvOrani,
      KDVTotal: tl(s.kdvTutariKurus),
    };
  });
  // Faturanın kendi tarihi; saat bilgisi o gün kesiliyorsa şimdiki saat (İstanbul), değilse öğlen
  const bugun = new Date(simdi.getTime() + 3 * 3600_000).toISOString().slice(0, 10);
  const saat = d.tarih === bugun ? new Date(simdi.getTime() + 3 * 3600_000).toISOString().slice(11, 19) : "12:00:00";
  const vkn = (c.vergiNo || c.tcKimlikNo || "").replace(/\D/g, "");
  const seri = tur === "earsiv" ? k.earsivSeri : k.efaturaSeri;
  return {
    InvoiceInfo: {
      UUID: randomUUID(),
      InvoiceType: "SATIS",
      ...(seri ? { InvoiceSerieOrNumber: seri } : {}),
      IssueDate: `${d.tarih}T${saat}`,
      CurrencyCode: "TRY",
      ...(tur === "efatura" ? { InvoiceProfile: "TEMELFATURA" } : { SalesPlatform: "NORMAL", SendType: "ELEKTRONIK" }),
      LineExtensionAmount: tl(d.araToplamKurus),
      GeneralAllowanceTotal: tl(d.iskontoKurus),
      GeneralKDV1Total: tl(kdvOran[1] ?? 0),
      GeneralKDV8Total: tl(kdvOran[8] ?? 0),
      GeneralKDV10Total: tl(kdvOran[10] ?? 0),
      GeneralKDV18Total: tl(kdvOran[18] ?? 0),
      GeneralKDV20Total: tl(kdvOran[20] ?? 0),
      KdvTotal: tl(d.kdvToplamKurus),
      PayableAmount: tl(d.genelToplamKurus),
    },
    CompanyInfo: {
      TaxNumber: firma.vergiNo,
      Name: firma.ad,
      TaxOffice: firma.vergiDairesi ?? "",
      Address: firma.adres ?? "",
      District: k.ilce,
      City: k.il,
      Country: "Türkiye",
      Phone: firma.telefon ?? "",
      Mail: firma.eposta ?? "",
    },
    CustomerInfo: {
      // Vergi/TC kimlik no yoksa nihai tüketici (11111111111) olarak e-Arşiv kesilir
      TaxNumber: vkn.length === 10 || vkn.length === 11 ? vkn : "11111111111",
      Name: c.unvan,
      TaxOffice: c.vergiDairesi ?? "",
      Address: c.adres || "-",
      District: c.ilce ?? "",
      City: c.il || "-",
      Country: "Türkiye",
      Mail: c.eposta ?? "",
      Phone: c.telefon ?? "",
    },
    InvoiceLines: satirlar,
    Notes: [`ERP belge no: ${d.belgeNo}`, d.notlar ?? ""].filter(Boolean).map((n) => n.slice(0, 500)),
  };
}

/**
 * Onaylı satış faturasını GİB'e iletir: alıcı e-Fatura mükellefiyse e-Fatura, değilse e-Arşiv.
 * Ağ çağrıları transaction dışında yapılır. Sonuç e_belgeler tablosuna yazılır (hata da kaydedilir).
 */
export async function ebelgeGonder(vt: Vt, p: { firmaId: string; kullaniciId: string | null }, belgeId: string) {
  const hazir = await vt(async (tx) => {
    const hesap = await kullanilabilirHesap(tx, "nilvera", "efatura");
    if (!hesap) throw new KullaniciHatasi("e-Fatura bağlantısı yok. Eklentiler → e-Fatura / e-Arşiv'i açıp Nilvera hesabınızı bağlayın.");
    const d = await belgeDetay(tx, belgeId);
    if (!d) throw new KullaniciHatasi("Belge bulunamadı.");
    if (d.tur !== "fatura" || d.yon !== "satis") throw new KullaniciHatasi("Yalnız satış faturaları e-belge olarak gönderilir.");
    if (d.durum !== "onaylandi") throw new KullaniciHatasi("Önce faturayı onaylayın.");
    const [onceki] = await tx.select().from(eBelgeler).where(eq(eBelgeler.belgeId, belgeId));
    if (onceki?.durum === "gonderildi") throw new KullaniciHatasi(`Bu fatura zaten ${onceki.tur === "efatura" ? "e-Fatura" : "e-Arşiv"} olarak gönderildi (${onceki.belgeNo ?? onceki.uuid}).`);
    const [firma] = await tx.select().from(firmalar).where(eq(firmalar.id, p.firmaId));
    return { hesap, d, firma: firma! };
  });
  const k = kimlikCoz(hazir.hesap);
  const kaydet = (v: { tur: "efatura" | "earsiv"; uuid: string; belgeNo: string | null; durum: "gonderildi" | "hata"; hata: string | null; etiket: string | null }) =>
    vt((tx) =>
      tx
        .insert(eBelgeler)
        .values({ firmaId: p.firmaId, belgeId, tur: v.tur, uuid: v.uuid, belgeNo: v.belgeNo, durum: v.durum, hata: v.hata, aliciEtiketi: v.etiket, kullaniciId: p.kullaniciId })
        .onConflictDoUpdate({
          target: eBelgeler.belgeId,
          set: { tur: v.tur, uuid: v.uuid, belgeNo: v.belgeNo, durum: v.durum, hata: v.hata, aliciEtiketi: v.etiket, updatedAt: new Date() },
        }),
    );

  let tur: "efatura" | "earsiv" = "earsiv";
  let etiket: string | null = null;
  let model: ReturnType<typeof faturaModeli> | null = null;
  try {
    const vkn = (hazir.d.cari?.vergiNo || hazir.d.cari?.tcKimlikNo || "").replace(/\D/g, "");
    if (vkn.length === 10 || vkn.length === 11) {
      const m = await mukellefSorgula(k, vkn);
      if (m.mukellef) {
        tur = "efatura";
        etiket = m.etiket;
      }
    }
    model = faturaModeli(hazir.d, hazir.firma, k, tur);
    const r = tur === "efatura" ? await efaturaGonder(k, model, etiket) : await earsivGonder(k, model);
    await kaydet({ tur, uuid: r.uuid, belgeNo: r.belgeNo, durum: "gonderildi", hata: null, etiket });
    await hesapHatasi(vt, hazir.hesap.id, null);
    return { tur, uuid: r.uuid, belgeNo: r.belgeNo };
  } catch (e) {
    const mesaj = (e as Error).message;
    await kaydet({ tur, uuid: (model?.InvoiceInfo.UUID as string | undefined) ?? randomUUID(), belgeNo: null, durum: "hata", hata: mesaj.slice(0, 1000), etiket }).catch(() => undefined);
    throw e;
  }
}

export async function ebelgeDurumu(tx: Tx, belgeId: string) {
  const [r] = await tx.select().from(eBelgeler).where(eq(eBelgeler.belgeId, belgeId));
  return r ?? null;
}

export async function sonEbelgeler(tx: Tx, limit = 30) {
  return tx
    .select({ e: eBelgeler, belgeNo: belgeler.belgeNo, tutar: belgeler.genelToplamKurus, cari: cariler.unvan })
    .from(eBelgeler)
    .innerJoin(belgeler, eq(belgeler.id, eBelgeler.belgeId))
    .leftJoin(cariler, eq(cariler.id, belgeler.cariId))
    .orderBy(desc(eBelgeler.updatedAt))
    .limit(limit);
}
