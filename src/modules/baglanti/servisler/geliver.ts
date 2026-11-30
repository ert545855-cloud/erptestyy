import "server-only";
import { z } from "zod";
import { istek, ServisHatasi, type KimlikDegerleri, type Servis } from "../tanim";

/**
 * Geliver kargo pazaryeri (https://geliver.io): tek API ile Yurtiçi, Aras, MNG, PTT, Sürat, HepsiJet ve diğerleri.
 * Gönderi oluşturulur → kargo firmalarının teklifleri gelir → en uygunu kabul edilince etiket (PDF) ve barkod oluşur.
 * Firmanın kendi kargo anlaşmaları da Geliver panelinden "Sağlayıcı hesabı" olarak eklenebilir.
 */
const KOK = "https://api.geliver.io/api/v1";

type Zarf<T> = { result?: boolean; message?: string; additionalMessage?: string; code?: string; data?: T };

async function cagir<T>(k: KimlikDegerleri, yontem: string, yol: string, govde?: unknown, sorgu?: Record<string, string>): Promise<T> {
  const url = new URL(KOK + yol);
  for (const [a, d] of Object.entries(sorgu ?? {})) url.searchParams.set(a, d);
  const r = await istek("Geliver", url.toString(), { method: yontem, govde, headers: { Authorization: `Bearer ${k.anahtar}` }, zamanAsimi: 30_000 });
  if (r.durum === 401 || r.durum === 403) throw new ServisHatasi("Geliver API anahtarı geçersiz ya da yetkisiz.");
  let v: Zarf<T> | null = null;
  try {
    v = r.metin ? (JSON.parse(r.metin) as Zarf<T>) : null;
  } catch {
    /* JSON değil */
  }
  if (r.durum >= 400 || v?.result === false) {
    const m = [v?.message, v?.additionalMessage].filter(Boolean).join(" — ").slice(0, 300);
    throw new ServisHatasi(`Geliver: ${m || `istek başarısız (HTTP ${r.durum})`}`);
  }
  return (v && v.data !== undefined ? v.data : v) as T;
}

export type GeliverAdres = { id?: string; name?: string; cityName?: string; districtName?: string; isRecipientAddress?: boolean; isDefault?: boolean; shortName?: string };
export type GeliverTeklif = { id: string; providerCode?: string; providerServiceCode?: string; totalAmount?: string; amount?: string; currency?: string; averageEstimatedTime?: number };
export type GeliverGonderi = {
  id: string;
  statusCode?: string;
  barcode?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  labelURL?: string;
  providerCode?: string;
  providerServiceCode?: string;
  test?: boolean;
  trackingStatus?: { trackingStatusCode?: string; trackingSubStatusCode?: string; statusDetails?: string; statusDate?: string; locationName?: string };
  offers?: { cheapest?: GeliverTeklif; fastest?: GeliverTeklif; list?: GeliverTeklif[]; percentageCompleted?: number | string };
};

/** Geliver sağlayıcı kodu → okunur kargo firması adı */
export function kargoAdi(kod: string | null | undefined): string {
  const k = String(kod ?? "").toUpperCase();
  const harita: Record<string, string> = {
    YURTICI: "Yurtiçi Kargo",
    ARAS: "Aras Kargo",
    MNG: "MNG Kargo",
    PTT: "PTT Kargo",
    SURAT: "Sürat Kargo",
    HEPSIJET: "HepsiJet",
    KOLAYGELSIN: "Kolay Gelsin",
    UPS: "UPS",
    DHL: "DHL",
    SENDEO: "Sendeo",
    TEX: "Trendyol Express",
  };
  for (const [a, ad] of Object.entries(harita)) if (k.startsWith(a)) return ad;
  return kod ? String(kod) : "Kargo";
}

export type GonderiGirdisi = {
  test: boolean;
  gondericiAdresId?: string | null;
  alici: { ad: string; telefon: string; eposta?: string | null; adres: string; ilAdi: string; ilKodu: string; ilce: string; postaKodu?: string | null };
  paket: { desi?: number; kg: number; en: number; boy: number; yukseklik: number };
  siparis: { no: string; tutarTl: number; kaynak: string };
  /** en_ucuz | en_hizli | sağlayıcı kodu (ör. YURTICI) */
  tercih: string;
};

const dize = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

/** Gönderiyi oluşturur, teklifleri bekler, tercihe göre teklifi kabul edip etiketli gönderiyi döndürür */
export async function etiketOlustur(k: KimlikDegerleri, g: GonderiGirdisi, bekleme = { deneme: 10, araMs: 1500 }): Promise<{ gonderi: GeliverGonderi; teklif: GeliverTeklif }> {
  const govde = {
    test: g.test,
    ...(g.gondericiAdresId ? { senderAddressID: g.gondericiAdresId } : {}),
    recipientAddress: {
      name: g.alici.ad.slice(0, 100),
      email: g.alici.eposta || undefined,
      phone: g.alici.telefon,
      address1: g.alici.adres.slice(0, 250),
      countryCode: "TR",
      cityName: g.alici.ilAdi,
      cityCode: g.alici.ilKodu,
      districtName: g.alici.ilce,
      ...(g.alici.postaKodu ? { zip: g.alici.postaKodu } : {}),
    },
    length: dize(g.paket.boy),
    width: dize(g.paket.en),
    height: dize(g.paket.yukseklik),
    distanceUnit: "cm",
    weight: dize(g.paket.kg),
    massUnit: "kg",
    order: { orderNumber: g.siparis.no.slice(0, 60), sourceIdentifier: g.siparis.kaynak, sourceCode: "API", totalAmount: dize(g.siparis.tutarTl), totalAmountCurrency: "TRY" },
  };
  let gonderi = await cagir<GeliverGonderi>(k, "POST", "/shipments", govde);
  for (let i = 0; i < bekleme.deneme && !teklifHazir(gonderi); i++) {
    await new Promise((r) => setTimeout(r, bekleme.araMs));
    gonderi = await cagir<GeliverGonderi>(k, "GET", `/shipments/${encodeURIComponent(gonderi.id)}`);
  }
  const teklif = teklifSec(gonderi, g.tercih);
  if (!teklif) throw new ServisHatasi("Geliver bu gönderi için kargo teklifi döndürmedi (adres, ilçe ya da ölçüleri kontrol edin).");
  const islem = await cagir<{ shipment?: GeliverGonderi; isPayed?: boolean }>(k, "POST", "/transactions", { offerID: teklif.id });
  return { gonderi: islem.shipment ?? (await gonderiGetir(k, gonderi.id)), teklif };
}

function teklifHazir(g: GeliverGonderi) {
  const o = g.offers;
  return !!o && (Number(o.percentageCompleted ?? 0) >= 100 || !!o.cheapest);
}

export function teklifSec(g: GeliverGonderi, tercih: string): GeliverTeklif | null {
  const o = g.offers;
  if (!o) return null;
  if (tercih === "en_hizli") return o.fastest ?? o.cheapest ?? null;
  if (tercih && tercih !== "en_ucuz") {
    const uygun = (o.list ?? []).filter((t) => String(t.providerCode ?? "").toUpperCase().startsWith(tercih.toUpperCase()));
    if (uygun.length) return uygun.sort((a, b) => Number(a.totalAmount ?? a.amount ?? 0) - Number(b.totalAmount ?? b.amount ?? 0))[0]!;
  }
  return o.cheapest ?? null;
}

export const gonderiGetir = (k: KimlikDegerleri, id: string) => cagir<GeliverGonderi>(k, "GET", `/shipments/${encodeURIComponent(id)}`);
export const gonderiIptal = (k: KimlikDegerleri, id: string) => cagir<unknown>(k, "DELETE", `/shipments/${encodeURIComponent(id)}`);

/** Kargo firmasının gönderiyi teslim aldığını gösteren durum mu? */
export function yolaCikti(g: GeliverGonderi): boolean {
  const d = String(g.trackingStatus?.trackingStatusCode ?? "").toUpperCase();
  return !!d && !["", "UNKNOWN", "PRE_TRANSIT", "INFORMATION_RECEIVED", "LABEL_CREATED"].includes(d);
}
export const teslimEdildi = (g: GeliverGonderi) => String(g.trackingStatus?.trackingStatusCode ?? "").toUpperCase() === "DELIVERED";

export const geliverServisi: Servis = {
  tur: "geliver",
  eklenti: "kargo",
  ad: "Geliver (Yurtiçi, Aras, MNG, PTT, Sürat…)",
  aciklama: "Sipariş hazırlama ekranından tek tıkla kargo etiketi: kargo firmalarının fiyatları karşılaştırılır, etiket ve takip numarası siparişe yazılır, kargo teslim alınca müşteriye SMS/WhatsApp gider.",
  yardim: [
    "geliver.io'da ücretsiz hesap açın; Ayarlar → Adresler'den gönderici (depo) adresinizi ekleyin.",
    "Kendi Yurtiçi/Aras/MNG anlaşmanız varsa Geliver'de Sağlayıcı Hesapları'na ekleyin; yoksa Geliver'in toplu fiyatları kullanılır.",
    "app.geliver.io/apitokens adresinden API anahtarı oluşturup buraya yapıştırın. Denemek için ortamı Test seçin (test etiketleri ücretlendirilmez).",
  ],
  alanlar: [
    { ad: "anahtar", etiket: "API anahtarı", tip: "gizli" },
    {
      ad: "ortam",
      etiket: "Ortam",
      tip: "secim",
      acik: true,
      secenekler: [
        { deger: "canli", etiket: "Canlı (gerçek etiket, ücretli)" },
        { deger: "test", etiket: "Test" },
      ],
    },
    {
      ad: "tercih",
      etiket: "Kargo seçimi",
      tip: "secim",
      acik: true,
      secenekler: [
        { deger: "en_ucuz", etiket: "En ucuz teklif" },
        { deger: "en_hizli", etiket: "En hızlı teklif" },
        { deger: "YURTICI", etiket: "Yurtiçi Kargo" },
        { deger: "ARAS", etiket: "Aras Kargo" },
        { deger: "MNG", etiket: "MNG Kargo" },
        { deger: "PTT", etiket: "PTT Kargo" },
        { deger: "SURAT", etiket: "Sürat Kargo" },
        { deger: "HEPSIJET", etiket: "HepsiJet" },
      ],
    },
    { ad: "kg", etiket: "Varsayılan paket ağırlığı (kg)", tip: "metin", acik: true, ipucu: "1", istegeBagli: true },
  ],
  kimlikSemasi: z.object({
    anahtar: z.string().trim().min(16, "API anahtarını yapıştırın.").max(400),
    ortam: z.enum(["canli", "test"]).default("canli"),
    tercih: z.string().trim().max(20).default("en_ucuz"),
    kg: z
      .string()
      .trim()
      .default("1")
      .transform((v) => v.replace(",", "."))
      .pipe(z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, "Paket ağırlığı sayı olmalı (ör. 1.5).")),
  }),

  async baglantiTesti(k) {
    const r = await cagir<GeliverAdres[] | { data?: GeliverAdres[] }>(k, "GET", "/addresses", undefined, { isRecipientAddress: "false", limit: "50" });
    const liste = Array.isArray(r) ? r : (r.data ?? []);
    const gondericiler = liste.filter((a) => a.isRecipientAddress !== true);
    const adres = gondericiler.find((a) => a.isDefault) ?? gondericiler[0];
    if (!adres?.id) throw new ServisHatasi("Geliver hesabınızda gönderici adresi yok. Geliver panelinde Ayarlar → Adresler'den depo adresinizi ekleyip tekrar deneyin.");
    const yer = [adres.districtName, adres.cityName].filter(Boolean).join(" / ");
    return {
      bilgi: `Gönderici adresi: ${adres.shortName || adres.name || "varsayılan"}${yer ? ` (${yer})` : ""}${k.ortam === "test" ? " · TEST ortamı" : ""}`,
      ayarlar: { gondericiAdresId: adres.id, gondericiAdi: adres.shortName || adres.name || null },
    };
  },
};
