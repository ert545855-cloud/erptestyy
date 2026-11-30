import "server-only";
import { z } from "zod";
import { bekle, ekOku, jsonIstek, parcala, pencereler, sayi, tlKurus, type Kanal, type Kimlik, type OrtakSiparis, type UrunAdayi } from "../kanal";

/** N11 REST API (api.n11.com). Kimlik: appkey + appsecret başlıkları. */
const KOK = "https://api.n11.com";

function istek<T>(k: Kimlik, yol: string, init: { method?: string; govde?: unknown } = {}) {
  return jsonIstek<T>("N11", `${KOK}${yol}`, { ...init, headers: { appkey: k.appKey!, appsecret: k.appSecret! } });
}

type N11Urun = { n11ProductId: number; stockCode: string; title: string; barcode?: string; salePrice?: number; listPrice?: number; quantity?: number; vatRate?: number; imageUrls?: string[] };
type N11Adres = { fullName?: string; address?: string; city?: string; district?: string; neighborhood?: string; gsm?: string; postalCode?: string; tcId?: string; taxId?: string; taxHouse?: string };
type N11Paket = {
  id: number;
  orderNumber: string;
  shipmentPackageStatus: string;
  customerfullName?: string;
  customerEmail?: string;
  taxId?: string;
  taxOffice?: string;
  tcIdentityNumber?: string;
  billingAddress?: N11Adres;
  shippingAddress?: N11Adres;
  lines: { orderLineId?: number; quantity: number; productName: string; stockCode?: string; barcode?: string; productId?: number; price?: number; dueAmount?: number; sellerInvoiceAmount?: number; vatRate?: number }[];
  totalAmount?: number;
  packageHistories?: unknown[];
  lastModifiedDate?: number;
  createdDate?: number;
  agreedDeliveryDate?: number;
};

/** İptal, bölünmüş (yerine yenisi açılır) ve iade paketleri alınmaz */
const ALINMAZ = new Set(["Cancelled", "UnPicked", "Split", "Returned", "UnSupplied"]);

export function n11Paketi(p: N11Paket): OrtakSiparis {
  const f = p.billingAddress ?? p.shippingAddress ?? {};
  const tarih = new Date(p.createdDate ?? p.lastModifiedDate ?? Date.now());
  return {
    uzakId: String(p.id),
    no: p.orderNumber,
    durum: p.shipmentPackageStatus,
    alinir: !ALINMAZ.has(p.shipmentPackageStatus),
    tarih,
    guncelleme: new Date(p.lastModifiedDate ?? tarih.getTime()),
    toplamTl: sayi(p.totalAmount),
    vergiDahil: true,
    musteri: {
      ad: f.fullName || p.customerfullName || "",
      eposta: p.customerEmail ?? null,
      telefon: f.gsm ?? null,
      adres: [f.address, f.neighborhood, f.postalCode].filter(Boolean).join(" "),
      il: f.city ?? null,
      ilce: f.district ?? null,
      vergiNo: p.taxId || f.taxId || p.tcIdentityNumber || f.tcId || null,
      vergiDairesi: p.taxOffice || f.taxHouse || null,
    },
    satirlar: p.lines.map((l) => ({
      uzakUrunId: l.productId ? String(l.productId) : "",
      uzakVaryasyonId: "",
      sku: l.stockCode ?? null,
      barkod: l.barcode ?? null,
      ad: l.productName,
      miktar: l.quantity,
      // Satıcının faturalayacağı tutar; yoksa ödenen tutar, o da yoksa birim fiyat × adet
      toplamTl: sayi(l.sellerInvoiceAmount ?? l.dueAmount ?? sayi(l.price) * l.quantity),
      kdvOrani: l.vatRate ?? null,
    })),
    ekSatirlar: [],
  };
}

export const n11Kanali: Kanal = {
  platform: "n11",
  ad: "N11",
  aciklama: "N11 mağazanız: ürünler, stok ve fiyat gönderimi, sipariş paketleri.",
  yardim: [
    "N11 Mağaza Yönetim Paneli → Hesabım → API Hesapları'ndan yeni API hesabı oluşturun.",
    "Oluşan Uygulama Anahtarı (appKey) ve Uygulama Şifresi'ni (appSecret) buraya yapıştırın.",
    "Ürünler N11'deki stok koduyla ERP stok koduna eşleşir.",
  ],
  kimlikAlanlari: [
    { ad: "appKey", etiket: "Uygulama anahtarı (appKey)", tip: "metin" },
    { ad: "appSecret", etiket: "Uygulama şifresi (appSecret)", tip: "gizli" },
  ],
  kimlikSemasi: z.object({
    appKey: z.string().trim().min(8, "Uygulama anahtarını girin").max(100),
    appSecret: z.string().trim().min(6, "Uygulama şifresini girin").max(100),
  }),
  fiyatGonderir: true,
  siteAdresi: () => "https://so.n11.com",

  async baglantiTesti(k) {
    const { veri } = await istek<{ totalElements?: number }>(k, "/ms/product-query?page=0&size=1");
    return { bilgi: `${veri.totalElements ?? 0} ürün` };
  },

  async *urunSayfalari(k) {
    for (let sayfa = 0; sayfa < 200; sayfa++) {
      const { veri } = await istek<{ content: N11Urun[]; totalPages?: number; last?: boolean }>(k, `/ms/product-query?page=${sayfa}&size=100`);
      const adaylar: UrunAdayi[] = (veri.content ?? [])
        .filter((u) => u.stockCode)
        .map((u) => ({
          uzakUrunId: String(u.n11ProductId),
          uzakVaryasyonId: "",
          sku: u.stockCode,
          barkod: u.barcode ?? null,
          ad: u.title,
          fiyatKurus: tlKurus(u.salePrice),
          stok: u.quantity ?? null,
          kdvOrani: u.vatRate ?? null,
          gorsel: u.imageUrls?.[0] ?? null,
          uzakEk: JSON.stringify({ liste: tlKurus(u.listPrice) }),
        }));
      yield adaylar;
      if (veri.last || sayfa + 1 >= (veri.totalPages ?? 0)) break;
      await bekle(200);
    }
  },

  async stokFiyatGonder(k, _a, degisimler) {
    // Satış ve liste fiyatı birlikte gönderilmeli; liste ≥ satış. Stok tam sayı. İstek başına en fazla 1000 kalem.
    for (const p of parcala(degisimler.filter((d) => d.sku), 1000)) {
      await istek(k, "/ms/product/tasks/price-stock-update", {
        method: "POST",
        govde: {
          payload: {
            integrator: "SwipeVerseERP",
            skus: p.map((d) => {
              const satis = d.fiyatKurus !== undefined ? d.fiyatKurus / 100 : undefined;
              const liste = Number(ekOku(d.uzakEk).liste ?? 0) / 100;
              return {
                stockCode: d.sku,
                ...(d.stok !== undefined ? { quantity: d.stok } : {}),
                ...(satis !== undefined ? { salePrice: satis, listPrice: Math.max(satis, liste) } : {}),
              };
            }),
          },
        },
      });
    }
  },

  async *siparisSayfalari(k, _a, baslangic) {
    for (const [a, b] of pencereler(baslangic, 14)) {
      for (let sayfa = 0; sayfa < 50; sayfa++) {
        const q = new URLSearchParams({
          startDate: String(a.getTime()),
          endDate: String(b.getTime()),
          page: String(sayfa),
          size: "100",
          orderByDirection: "ASC",
        });
        const { veri } = await istek<{ content: N11Paket[]; totalPages?: number }>(k, `/rest/delivery/v1/shipmentPackages?${q}`);
        yield (veri.content ?? []).map(n11Paketi);
        if (sayfa + 1 >= (veri.totalPages ?? 0)) break;
        await bekle(200);
      }
    }
  },
};
