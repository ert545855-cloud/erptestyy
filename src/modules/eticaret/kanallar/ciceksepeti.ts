import "server-only";
import { z } from "zod";
import { bekle, ekOku, jsonIstek, parcala, pencereler, sayi, tlKurus, type Kanal, type Kimlik, type OrtakSiparis, type UrunAdayi } from "../kanal";

/**
 * Çiçeksepeti Satıcı API (apis.ciceksepeti.com/api/v1). Kimlik: x-api-key başlığı + User-Agent'ta satıcı kimliği.
 * Siparişler alt sipariş (orderItemId) başına bir satır gelir; aynı orderId'li satırlar tek belgede birleşir.
 * Stok/fiyat yazımı kuyruğa girer (en fazla 200 kalem); aynı gövde 30 dakikada bir, farklı gövde saniyede bir gönderilebilir.
 */
const KOK = "https://apis.ciceksepeti.com/api/v1";

function istek<T>(k: Kimlik, yol: string, init: { method?: string; govde?: unknown } = {}) {
  return jsonIstek<T>("Çiçeksepeti", `${KOK}${yol}`, { ...init, headers: { "x-api-key": k.apiKey!, "User-Agent": k.saticiId! } });
}

/** Yanıtta alan adlarının baş harfi büyük de gelebiliyor (StockQuantity, SalesPrice) */
const al = (o: Record<string, unknown>, ad: string): unknown => o[ad] ?? o[ad[0]!.toUpperCase() + ad.slice(1)];

type CsUrun = Record<string, unknown> & { productName?: string; productCode?: string; stockCode?: string; barcode?: string | null; images?: string[] | null; isActive?: boolean | null };

export type CsSatir = {
  orderId: number;
  orderItemId: number;
  orderCreateDate?: string | null;
  orderCreateTime?: string | null;
  orderModifyDate?: string | null;
  orderModifyTime?: string | null;
  orderItemStatusId?: number | null;
  orderProductStatus?: string | null;
  isOrderStatusActive?: boolean | null;
  cancellationResult?: string | null;
  totalPrice?: number | null;
  invoicePrice?: number | null;
  itemPrice?: number | null;
  quantity?: number | null;
  productId?: number | null;
  productCode?: string | null;
  code?: string | null;
  barcode?: string | null;
  name?: string | null;
  variantName?: string | null;
  receiverName?: string | null;
  receiverPhone?: string | null;
  receiverAddress?: string | null;
  receiverCity?: string | null;
  receiverDistrict?: string | null;
  receiverRegion?: string | null;
  zipCode?: string | null;
  senderName?: string | null;
  senderCompanyName?: string | null;
  senderAddress?: string | null;
  senderCity?: string | null;
  senderDistrict?: string | null;
  senderPhone?: string | null;
  senderEmail?: string | null;
  invoiceEmail?: string | null;
  senderTaxNumber?: string | null;
  senderTaxOfficeName?: string | null;
  cardMessage?: string | null;
};

/** "2026-11-30", "30.11.2026" ya da tam ISO; saat ayrı gelebilir. Türkiye saati (UTC+3) varsayılır. */
export function csTarih(tarih?: string | null, saat?: string | null): Date | null {
  if (!tarih) return null;
  const t = tarih.trim();
  const tr = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  const p = tr ? [tr[3], tr[2], tr[1], tr[4], tr[5], tr[6]] : iso ? [iso[1], iso[2], iso[3], iso[4], iso[5], iso[6]] : null;
  if (!p) {
    const d = new Date(t);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(t) && iso) return new Date(t);
  const s = (saat ?? "").match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const [sa, dk, sn] = p[3] ? [p[3], p[4], p[5]] : s ? [s[1], s[2], s[3]] : ["0", "0", "0"];
  return new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]), Number(sa) - 3, Number(dk ?? 0), Number(sn ?? 0)));
}

/** Türkiye saatiyle "YYYY-MM-DDTHH:mm:ss" */
const trSaati = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 19);

/** Kargodan iade (18) ve iptal edilmiş alt siparişler alınmaz */
const satirAlinir = (s: CsSatir) => s.isOrderStatusActive !== false && !s.cancellationResult && s.orderItemStatusId !== 18;

/** Aynı orderId'li alt sipariş satırlarını tek siparişe çevirir */
export function csSiparisi(satirlar: CsSatir[]): OrtakSiparis {
  const ilk = satirlar[0]!;
  const gecerli = satirlar.filter(satirAlinir);
  const tarih = csTarih(ilk.orderCreateDate, ilk.orderCreateTime) ?? new Date();
  const guncelleme = satirlar.map((s) => csTarih(s.orderModifyDate, s.orderModifyTime)?.getTime() ?? 0).reduce((a, b) => Math.max(a, b), tarih.getTime());
  const sat = gecerli.map((s) => ({
    // Ürün listesindeki kimlik productCode'dur; yoksa eşleşme stok koduna düşer
    uzakUrunId: s.productCode || (s.productId ? String(s.productId) : ""),
    uzakVaryasyonId: "",
    sku: s.code || s.productCode || null,
    barkod: s.barcode ?? null,
    ad: [s.name, s.variantName].filter(Boolean).join(" ") || "Ürün",
    miktar: s.quantity || 1,
    // Alt siparişin indirimli, KDV dahil toplamı
    toplamTl: sayi(s.totalPrice ?? s.invoicePrice ?? sayi(s.itemPrice) * (s.quantity || 1)),
  }));
  return {
    uzakId: String(ilk.orderId),
    no: String(ilk.orderId),
    durum: ilk.orderProductStatus || String(ilk.orderItemStatusId ?? ""),
    alinir: sat.length > 0,
    tarih,
    guncelleme: new Date(guncelleme),
    toplamTl: sat.reduce((a, s) => a + s.toplamTl, 0),
    vergiDahil: true,
    musteri: {
      ad: ilk.senderName || ilk.receiverName || "Çiçeksepeti müşterisi",
      firma: ilk.senderCompanyName || null,
      eposta: ilk.invoiceEmail || ilk.senderEmail || null,
      telefon: ilk.senderPhone || ilk.receiverPhone || null,
      adres: ilk.senderAddress || ilk.receiverAddress || null,
      il: ilk.senderCity || ilk.receiverCity || null,
      ilce: ilk.senderDistrict || ilk.receiverDistrict || null,
      vergiNo: ilk.senderTaxNumber || null,
      vergiDairesi: ilk.senderTaxOfficeName || null,
    },
    teslimat: ilk.receiverAddress
      ? { ad: ilk.receiverName || ilk.senderName || "", telefon: ilk.receiverPhone ?? null, adres: ilk.receiverAddress, il: ilk.receiverCity ?? null, ilce: ilk.receiverDistrict || ilk.receiverRegion || null, postaKodu: ilk.zipCode ?? null }
      : null,
    satirlar: sat,
    ekSatirlar: [],
    not: ilk.cardMessage ? `Kart notu: ${ilk.cardMessage}` : null,
  };
}

export const ciceksepetiKanali: Kanal = {
  platform: "ciceksepeti",
  ad: "Çiçeksepeti",
  aciklama: "Çiçeksepeti mağazanız: ürünler, stok ve fiyat gönderimi, siparişler.",
  yardim: [
    "Çiçeksepeti satıcı panelinde Ürün & Pazarlama Yönetimi → Ürün Listesi sayfasında “Api Erişim”in üzerine gelin; API anahtarı orada görünür.",
    "Görünmüyorsa panelin sağ üstündeki mesajlardan destek ekibine “API KEY / Supplier ID istiyorum” konusuyla yazın.",
    "Satıcı (Supplier) ID'niz panelin üst kısmında ve API bilgileri e-postasında yazar.",
    "Ürünler Çiçeksepeti'ndeki stok koduyla ERP stok koduna eşleşir. Stok/fiyat değişikliği Çiçeksepeti'nde birkaç saat içinde görünür.",
  ],
  kimlikAlanlari: [
    { ad: "saticiId", etiket: "Satıcı (Supplier) ID", tip: "metin", acik: true },
    { ad: "apiKey", etiket: "API anahtarı", tip: "gizli" },
  ],
  kimlikSemasi: z.object({
    saticiId: z.string().trim().regex(/^\d{1,12}$/, "Satıcı ID yalnız rakamdan oluşur"),
    apiKey: z.string().trim().min(10, "API anahtarını girin").max(200),
  }),
  fiyatGonderir: true,
  siteAdresi: () => "https://seller.ciceksepeti.com",

  async baglantiTesti(k) {
    const { veri } = await istek<{ totalCount?: number }>(k, "/Products?Page=1&PageSize=1");
    return { bilgi: `${veri.totalCount ?? 0} ürün` };
  },

  async *urunSayfalari(k) {
    const boyut = 60;
    for (let sayfa = 1; sayfa <= 500; sayfa++) {
      const { veri } = await istek<{ totalCount?: number; products?: CsUrun[] }>(k, `/Products?Page=${sayfa}&PageSize=${boyut}`);
      const urunler = veri.products ?? [];
      const adaylar: UrunAdayi[] = urunler
        .filter((u) => u.stockCode)
        .map((u) => ({
          uzakUrunId: String(u.productCode || u.stockCode),
          uzakVaryasyonId: "",
          sku: u.stockCode!,
          barkod: u.barcode ?? null,
          ad: u.productName ?? u.stockCode!,
          fiyatKurus: tlKurus(al(u, "salesPrice")),
          stok: al(u, "stockQuantity") == null ? null : sayi(al(u, "stockQuantity")),
          gorsel: u.images?.[0] ?? null,
          uzakEk: JSON.stringify({ liste: tlKurus(al(u, "listPrice")) }),
        }));
      yield adaylar;
      if (urunler.length < boyut || sayfa * boyut >= (veri.totalCount ?? 0)) break;
      await bekle(300);
    }
  },

  async stokFiyatGonder(k, _a, degisimler) {
    const kalemler = degisimler.filter((d) => d.sku);
    // Stok ve fiyat aynı kalemde birlikte gönderilemiyor: ayrı istekler
    const stoklar = kalemler.filter((d) => d.stok !== undefined).map((d) => ({ stockCode: d.sku, stockQuantity: d.stok }));
    const fiyatlar = kalemler
      .filter((d) => d.fiyatKurus !== undefined)
      .map((d) => {
        const satis = d.fiyatKurus! / 100;
        const liste = Number(ekOku(d.uzakEk).liste ?? 0) / 100;
        // Liste fiyatı satıştan büyük değilse gönderilmez (Çiçeksepeti eşit liste fiyatını reddeder)
        return { stockCode: d.sku, salesPrice: satis, ...(liste > satis ? { listPrice: liste } : {}) };
      });
    let ilk = true;
    for (const p of [...parcala(stoklar, 200), ...parcala(fiyatlar, 200)]) {
      if (!ilk) await bekle(1100);
      ilk = false;
      await istek(k, "/Products/price-and-stock", { method: "PUT", govde: { items: p } });
    }
  },

  async *siparisSayfalari(k, _a, baslangic) {
    // Tarih aralığı en fazla 14 gün, sayfa en fazla 100 satır
    for (const [a, b] of pencereler(baslangic, 13)) {
      const gruplar = new Map<number, CsSatir[]>();
      for (let sayfa = 0; sayfa < 200; sayfa++) {
        const { veri } = await istek<{ pageCount?: number; orderListCount?: number; supplierOrderListWithBranch?: CsSatir[] }>(k, "/Order/GetOrders", {
          method: "POST",
          govde: { startDate: trSaati(a), endDate: trSaati(b), pageSize: 100, page: sayfa },
        });
        for (const s of veri.supplierOrderListWithBranch ?? []) {
          if (!s.orderId) continue;
          const g = gruplar.get(s.orderId) ?? [];
          g.push(s);
          gruplar.set(s.orderId, g);
        }
        if (sayfa + 1 >= (veri.pageCount ?? 0)) break;
        await bekle(300);
      }
      const siparisler = [...gruplar.values()].map(csSiparisi);
      if (siparisler.length) yield siparisler;
    }
  },
};
