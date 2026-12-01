import "server-only";
import { z } from "zod";
import { bekle, ekOku, jsonIstek, KanalHatasi, parcala, pencereler, sayi, tlKurus, type Kanal, type Kimlik, type OrtakSiparis, type UrunAdayi } from "../kanal";

/**
 * Pazarama İş Ortağım API (isortagimapi.pazarama.com). Kimlik: panelden alınan API Key + Secret ile
 * client_credentials (scope merchantgatewayapi.fullaccess) → 1 saatlik Bearer belirteci. Belirteç kimliğe yazılır.
 * Stok ve fiyat ayrı uçlardan, ürün koduyla (barkod) güncellenir; ardışık yazımlar arasında 10 saniye beklenir.
 */
const KOK = "https://isortagimapi.pazarama.com";
const GIRIS = "https://isortagimgiris.pazarama.com/connect/token";
const YAZMA_ARALIGI = process.env.NODE_ENV === "test" ? 0 : 10_000;

async function erisim(k: Kimlik, yenile = false): Promise<string> {
  if (!yenile && k.erisim && Number(k.bitis ?? 0) > Date.now() + 5 * 60_000) return k.erisim;
  let r: Response;
  try {
    r = await fetch(GIRIS, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        Authorization: `Basic ${Buffer.from(`${k.apiKey}:${k.apiSecret}`).toString("base64")}`,
      },
      body: new URLSearchParams({ grant_type: "client_credentials", scope: "merchantgatewayapi.fullaccess" }).toString(),
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new KanalHatasi("Pazarama giriş sunucusuna bağlanılamadı.");
  }
  const v = (await r.json().catch(() => ({}))) as { data?: { accessToken?: string; expiresIn?: number }; access_token?: string; expires_in?: number; error?: string };
  const belirtec = v.data?.accessToken ?? v.access_token;
  if (!r.ok || !belirtec) {
    if (r.status === 400 || r.status === 401 || v.error === "invalid_client") throw new KanalHatasi("Pazarama API Key ya da Secret hatalı (panelde yeni anahtar ürettiyseniz eskisi geçersizdir).", 401);
    throw new KanalHatasi(`Pazarama belirteç vermedi (${v.error ?? r.status}).`);
  }
  k.erisim = belirtec;
  k.bitis = String(Date.now() + (v.data?.expiresIn ?? v.expires_in ?? 3600) * 1000);
  return belirtec;
}

type Zarf<T> = { success?: boolean; data?: T; message?: string | null; userMessage?: string | null };

async function istek<T>(k: Kimlik, yol: string, init: { method?: string; govde?: unknown } = {}): Promise<T> {
  for (let deneme = 0; ; deneme++) {
    try {
      const { veri } = await jsonIstek<Zarf<T>>("Pazarama", `${KOK}${yol}`, { ...init, headers: { Authorization: `Bearer ${await erisim(k, deneme > 0)}` } });
      if (veri.success === false) throw new KanalHatasi(`Pazarama: ${veri.userMessage || veri.message || "işlem reddedildi"}`);
      return veri.data as T;
    } catch (e) {
      if ((e as KanalHatasi).durum === 401 && deneme === 0) continue;
      throw e;
    }
  }
}

/** Tutar alanları { value, valueString } nesnesi ya da sayı gelebilir */
const para = (v: unknown): number => (v && typeof v === "object" ? sayi((v as { value?: unknown }).value) : sayi(v));
const metin = (...v: unknown[]): string | null => {
  for (const x of v) if (typeof x === "string" && x.trim()) return x.trim();
  return null;
};

type PzUrun = { name?: string; displayName?: string; code?: string; stockCode?: string; stockCount?: number; listPrice?: number; salePrice?: number; vatRate?: number; images?: { imageUrl?: string; url?: string }[] };

type PzAdres = Record<string, unknown> & { address?: string; addressDetail?: string; cityName?: string; city?: string; districtName?: string; district?: string; nameSurname?: string; name?: string; phoneNumber?: string; phone?: string; zipCode?: string; taxNumber?: string; taxOffice?: string; companyName?: string; identityNumber?: string };
type PzKalem = Record<string, unknown> & {
  orderItemId?: string;
  orderItemStatus?: number;
  quantity?: number;
  totalPrice?: unknown;
  salePrice?: unknown;
  price?: unknown;
  taxAmount?: unknown;
  vatRate?: number;
  product?: { productId?: string; name?: string; code?: string; stockCode?: string; vatRate?: number };
  productName?: string;
  productCode?: string;
  stockCode?: string;
};
export type PzSiparis = Record<string, unknown> & {
  orderId?: string;
  orderNumber?: number | string;
  orderDate?: string;
  orderAmount?: unknown;
  orderStatus?: number;
  customerName?: string;
  customerEmail?: string;
  shipmentAddress?: PzAdres;
  billingAddress?: PzAdres;
  items?: PzKalem[];
};

/** İptal edildi (6) ve iptal süreci başlatıldı (18) kalemleri alınmaz */
const ALINMAZ = new Set([6, 18]);

/** Pazarama sipariş saati Türkiye saati (UTC+3), saat dilimi eki olmadan gelir */
function pzTarih(t?: string): Date {
  if (!t) return new Date();
  return new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(t) ? t : `${t.replace(" ", "T")}+03:00`);
}

export function pzSiparisi(s: PzSiparis): OrtakSiparis {
  const kalemler = (s.items ?? []).filter((i) => !ALINMAZ.has(Number(i.orderItemStatus ?? s.orderStatus)));
  const f = s.billingAddress ?? s.shipmentAddress ?? {};
  const t = s.shipmentAddress ?? f;
  const tarih = pzTarih(s.orderDate);
  return {
    uzakId: String(s.orderId ?? s.orderNumber),
    no: String(s.orderNumber ?? s.orderId),
    durum: String(s.orderStatus ?? ""),
    alinir: kalemler.length > 0 && !ALINMAZ.has(Number(s.orderStatus)),
    tarih,
    guncelleme: tarih,
    toplamTl: para(s.orderAmount),
    vergiDahil: true,
    musteri: {
      ad: metin(f.nameSurname, f.name, s.customerName) ?? "Pazarama müşterisi",
      firma: metin(f.companyName),
      eposta: metin(s.customerEmail),
      telefon: metin(f.phoneNumber, f.phone, t.phoneNumber),
      adres: metin(f.addressDetail, f.address),
      il: metin(f.cityName, f.city),
      ilce: metin(f.districtName, f.district),
      vergiNo: metin(f.taxNumber, f.identityNumber),
      vergiDairesi: metin(f.taxOffice),
    },
    teslimat: s.shipmentAddress
      ? {
          ad: metin(t.nameSurname, t.name, s.customerName) ?? "",
          telefon: metin(t.phoneNumber, t.phone),
          adres: metin(t.addressDetail, t.address) ?? "",
          il: metin(t.cityName, t.city),
          ilce: metin(t.districtName, t.district),
          postaKodu: metin(t.zipCode),
        }
      : null,
    satirlar: kalemler.map((i) => {
      const miktar = Number(i.quantity ?? 1) || 1;
      const toplam = i.totalPrice !== undefined ? para(i.totalPrice) : para(i.salePrice ?? i.price) * miktar;
      return {
        uzakUrunId: String(i.product?.productId ?? i.product?.code ?? i.productCode ?? ""),
        uzakVaryasyonId: "",
        sku: metin(i.product?.stockCode, i.stockCode, i.product?.code, i.productCode),
        barkod: metin(i.product?.code, i.productCode),
        ad: metin(i.product?.name, i.productName) ?? "Ürün",
        miktar,
        toplamTl: toplam,
        kdvOrani: i.product?.vatRate ?? i.vatRate ?? null,
      };
    }),
    ekSatirlar: [],
  };
}

const gun = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 10);

export const pazaramaKanali: Kanal = {
  platform: "pazarama",
  ad: "Pazarama",
  aciklama: "Pazarama mağazanız: onaylı ürünler, stok ve fiyat gönderimi, siparişler.",
  yardim: [
    "isortagim.pazarama.com'a girin; sağ üstte Hesabım → Hesap Bilgileri → Entegrasyon Bilgileri sekmesini açın.",
    "API Key ve API Secret'ı buraya yapıştırın. “Yeni API Key Üret”e basarsanız eski anahtar hemen geçersiz olur.",
    "Ürünler Pazarama'daki ürün kodu (barkod) ya da stok koduyla ERP'ye eşleşir.",
  ],
  kimlikAlanlari: [
    { ad: "apiKey", etiket: "API Key", tip: "metin", acik: true },
    { ad: "apiSecret", etiket: "API Secret", tip: "gizli" },
  ],
  kimlikSemasi: z.object({
    apiKey: z.string().trim().min(8, "API Key'i girin").max(200),
    apiSecret: z.string().trim().min(8, "API Secret'ı girin").max(200),
  }),
  kimlikBirlestir(yeni, eski) {
    // Anahtar değişmediyse geçerli belirteç korunur
    if (eski.apiKey === yeni.apiKey && eski.apiSecret === yeni.apiSecret && eski.erisim) return { ...yeni, erisim: eski.erisim, bitis: eski.bitis ?? "0" };
    return yeni;
  },
  fiyatGonderir: true,
  siteAdresi: () => "https://isortagim.pazarama.com",

  async baglantiTesti(k) {
    const urunler = await istek<PzUrun[]>(k, "/product/getProducts?Approved=true&Size=1&Page=1");
    return { bilgi: `Bağlandı${Array.isArray(urunler) && urunler.length ? "; onaylı ürünler okunabiliyor" : ""}` };
  },

  async *urunSayfalari(k) {
    const boyut = 100;
    for (let sayfa = 1; sayfa <= 500; sayfa++) {
      const urunler = (await istek<PzUrun[]>(k, `/product/getProducts?Approved=true&Size=${boyut}&Page=${sayfa}`)) ?? [];
      const adaylar: UrunAdayi[] = urunler
        .filter((u) => u.code)
        .map((u) => ({
          uzakUrunId: u.code!,
          uzakVaryasyonId: "",
          sku: u.stockCode || u.code!,
          barkod: u.code!,
          ad: u.displayName || u.name || u.code!,
          fiyatKurus: tlKurus(u.salePrice),
          stok: u.stockCount ?? null,
          kdvOrani: u.vatRate ?? null,
          gorsel: u.images?.[0]?.imageUrl ?? u.images?.[0]?.url ?? null,
          uzakEk: JSON.stringify({ kod: u.code, liste: tlKurus(u.listPrice) }),
        }));
      yield adaylar;
      if (urunler.length < boyut) break;
      await bekle(300);
    }
  },

  async stokFiyatGonder(k, _a, degisimler) {
    const kod = (d: (typeof degisimler)[number]) => String(ekOku(d.uzakEk).kod ?? d.uzakUrunId);
    const stoklar = degisimler.filter((d) => d.stok !== undefined).map((d) => ({ code: kod(d), stockCount: d.stok }));
    const fiyatlar = degisimler
      .filter((d) => d.fiyatKurus !== undefined)
      .map((d) => {
        const satis = d.fiyatKurus! / 100;
        return { code: kod(d), salePrice: satis, listPrice: Math.max(satis, Number(ekOku(d.uzakEk).liste ?? 0) / 100) };
      });
    const isler = [...parcala(stoklar, 1000).map((p) => ["/product/updateStock", p] as const), ...parcala(fiyatlar, 1000).map((p) => ["/product/updatePrice", p] as const)];
    for (const [i, [yol, p]] of isler.entries()) {
      if (i > 0) await bekle(YAZMA_ARALIGI);
      await istek(k, yol, { method: "POST", govde: { items: p } });
    }
  },

  async *siparisSayfalari(k, _a, baslangic) {
    for (const [a, b] of pencereler(baslangic, 14)) {
      const toplu: OrtakSiparis[] = [];
      for (let sayfa = 1; sayfa <= 100; sayfa++) {
        const veri = await istek<PzSiparis[] | { orderList?: PzSiparis[] }>(k, "/order/getOrdersForApi", {
          method: "POST",
          govde: { startDate: gun(a), endDate: gun(b), page: sayfa, size: 100 },
        });
        const liste = Array.isArray(veri) ? veri : (veri?.orderList ?? []);
        toplu.push(...liste.filter((s) => s.orderId || s.orderNumber).map(pzSiparisi));
        if (liste.length < 100) break;
        await bekle(300);
      }
      if (toplu.length) yield toplu;
    }
  },
};
