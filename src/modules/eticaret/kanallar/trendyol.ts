import "server-only";
import { z } from "zod";
import { agactaAra, yapraklar } from "../listeleme";
import { basicAuth, bekle, ekOku, jsonIstek, KanalHatasi, parcala, pencereler, sayi, tlKurus, type Hakedis, type Kanal, type Kimlik, type OrtakSiparis, type UrunAdayi } from "../kanal";

/**
 * Trendyol Pazaryeri (apigw.trendyol.com/integration). Kimlik: Satıcı ID + API Key + API Secret (Basic).
 * Her istekte "<satıcıId> - SelfIntegration" User-Agent'ı zorunludur. Hız sınırı: uç başına 10 sn'de 50 istek.
 */
const KOK = "https://apigw.trendyol.com/integration";

function istek<T>(k: Kimlik, yol: string, init: { method?: string; govde?: unknown; magaza?: boolean } = {}) {
  return jsonIstek<T>("Trendyol", `${KOK}/${yol}`, {
    method: init.method,
    govde: init.govde,
    headers: {
      Authorization: basicAuth(k.apiKey!, k.apiSecret!),
      "User-Agent": `${k.saticiId} - SelfIntegration`,
      // Ürün v2 servisleri vitrin kodu ister (Türkiye: TR)
      ...(init.magaza ? { storeFrontCode: "TR" } : {}),
    },
  });
}

type TyUrunSayfasi = {
  totalPages: number;
  page: number;
  content: {
    contentId: number;
    productMainId?: string;
    title: string;
    images?: { url: string }[];
    variants: {
      variantId?: number;
      barcode: string;
      stockCode?: string;
      price?: { salePrice?: number; listPrice?: number };
      stock?: { quantity?: number };
      vatRate?: number;
      onSale?: boolean;
    }[];
  }[];
};

type TyPaket = {
  shipmentPackageId: number;
  orderNumber: string;
  status: string;
  customerFirstName?: string;
  customerLastName?: string;
  customerEmail?: string;
  invoiceAddress?: { fullName?: string; company?: string; address1?: string; fullAddress?: string; city?: string; district?: string; postalCode?: string; phone?: string; taxNumber?: string; taxOffice?: string };
  lines: {
    productName: string;
    barcode?: string;
    stockCode?: string;
    merchantSku?: string;
    contentId?: number;
    quantity: number;
    lineGrossAmount?: number;
    lineSellerDiscount?: number;
    lineUnitPrice?: number;
    amount?: number;
    discount?: number;
    vatRate?: number;
    vatBaseAmount?: number;
  }[];
  packageTotalPrice?: number;
  totalPrice?: number;
  orderDate: number;
  lastModifiedDate?: number;
  commercial?: boolean;
};

/** Paketin ERP'ye alınacağı durumlar (iptal, tedarik edilemedi, iade, ödeme bekleyen alınmaz) */
const ALINAN = new Set(["Created", "Picking", "Invoiced", "Shipped", "Delivered", "AtCollectionPoint", "UnDelivered", "Verified"]);

export function trendyolPaketi(p: TyPaket): OrtakSiparis {
  const f = p.invoiceAddress ?? {};
  const satirlar = p.lines.map((l) => {
    // Satır alanları birim başınadır. Faturaya Trendyol'un karşıladığı indirim değil, satıcı indirimi yansır.
    const brut = sayi(l.lineGrossAmount ?? l.amount);
    const saticiIndirim = sayi(l.lineSellerDiscount ?? l.discount);
    const birim = brut > 0 ? brut - saticiIndirim : sayi(l.lineUnitPrice);
    return {
      uzakUrunId: l.contentId ? String(l.contentId) : "",
      uzakVaryasyonId: l.barcode ?? "",
      sku: l.stockCode ?? l.merchantSku ?? null,
      barkod: l.barcode ?? null,
      ad: l.productName,
      miktar: l.quantity,
      toplamTl: Math.max(0, birim) * l.quantity,
      kdvOrani: l.vatRate ?? null,
    };
  });
  const ad = f.fullName || [p.customerFirstName, p.customerLastName].filter(Boolean).join(" ");
  return {
    uzakId: String(p.shipmentPackageId),
    no: p.orderNumber,
    durum: p.status,
    alinir: ALINAN.has(p.status),
    tarih: new Date(p.orderDate),
    guncelleme: new Date(p.lastModifiedDate ?? p.orderDate),
    toplamTl: sayi(p.packageTotalPrice ?? p.totalPrice),
    vergiDahil: true,
    musteri: {
      ad,
      firma: f.company || null,
      eposta: p.customerEmail ?? null,
      telefon: f.phone ?? null,
      adres: [f.fullAddress || f.address1, f.postalCode].filter(Boolean).join(" "),
      il: f.city ?? null,
      ilce: f.district ?? null,
      vergiNo: f.taxNumber ?? null,
      vergiDairesi: f.taxOffice ?? null,
    },
    satirlar,
    ekSatirlar: [],
    not: p.commercial ? "Kurumsal (B2B) sipariş" : null,
  };
}

export const trendyolKanali: Kanal = {
  platform: "trendyol",
  ad: "Trendyol",
  aciklama: "Trendyol Pazaryeri mağazanız: ürünler, stok ve fiyat gönderimi, sipariş paketleri.",
  yardim: [
    "Trendyol Satıcı Paneli → sağ üstte mağaza adı → Hesap Bilgilerim → Entegrasyon Bilgileri'ne girin.",
    "Satıcı ID (Cari ID), API Key ve API Secret değerlerini buraya yapıştırın.",
    "Ürünler barkodla eşleşir: ERP ürününün barkodu ya da stok kodu Trendyol'daki ile aynı olmalı.",
  ],
  kimlikAlanlari: [
    { ad: "saticiId", etiket: "Satıcı ID (Cari ID)", tip: "metin", acik: true, ipucu: "123456" },
    { ad: "apiKey", etiket: "API Key", tip: "metin" },
    { ad: "apiSecret", etiket: "API Secret", tip: "gizli" },
  ],
  kimlikSemasi: z.object({
    saticiId: z.string().trim().regex(/^\d{1,12}$/, "Satıcı ID yalnız rakamlardan oluşur."),
    apiKey: z.string().trim().min(8, "API Key girin").max(100),
    apiSecret: z.string().trim().min(8, "API Secret girin").max(100),
  }),
  fiyatGonderir: true,
  siteAdresi: (k) => `https://www.trendyol.com/magaza/m-${k.saticiId}`,

  async baglantiTesti(k) {
    const { veri } = await istek<{ totalElements?: number }>(k, `product/sellers/${k.saticiId}/products/approved?page=0&size=1`);
    return { bilgi: `${veri.totalElements ?? 0} onaylı ürün` };
  },

  async *urunSayfalari(k) {
    // V2 ürün servisi page×size ≤ 10.000 ile sınırlı
    for (let sayfa = 0; sayfa < 100; sayfa++) {
      const { veri } = await istek<TyUrunSayfasi>(k, `product/sellers/${k.saticiId}/products/approved?page=${sayfa}&size=100`);
      const adaylar: UrunAdayi[] = [];
      for (const u of veri.content ?? []) {
        for (const v of u.variants ?? []) {
          if (!v.barcode) continue;
          adaylar.push({
            uzakUrunId: String(u.contentId),
            uzakVaryasyonId: v.barcode,
            sku: v.stockCode || v.barcode,
            barkod: v.barcode,
            ad: u.variants.length > 1 ? `${u.title} (${v.barcode})` : u.title,
            fiyatKurus: tlKurus(v.price?.salePrice),
            stok: v.stock?.quantity ?? null,
            kdvOrani: v.vatRate ?? null,
            gorsel: u.images?.[0]?.url ?? null,
            uzakEk: JSON.stringify({ liste: tlKurus(v.price?.listPrice) }),
          });
        }
      }
      yield adaylar;
      if (sayfa + 1 >= (veri.totalPages ?? 0)) break;
      await bekle(250);
    }
  },

  async stokFiyatGonder(k, _a, degisimler) {
    // Aynı gövde 15 dk içinde tekrar gönderilirse hata verir: yalnız değişenler gider. Tek istekte en fazla 1000 kalem.
    for (const parca of parcala(degisimler, 1000)) {
      await istek(k, `inventory/sellers/${k.saticiId}/products/price-and-inventory`, {
        method: "POST",
        govde: {
          items: parca.map((d) => {
            const satis = d.fiyatKurus !== undefined ? d.fiyatKurus / 100 : undefined;
            const liste = Number(ekOku(d.uzakEk).liste ?? 0) / 100;
            return {
              barcode: d.uzakVaryasyonId,
              ...(d.stok !== undefined ? { quantity: d.stok } : {}),
              // Liste fiyatı satış fiyatından düşük olamaz
              ...(satis !== undefined ? { salePrice: satis, listPrice: Math.max(satis, liste) } : {}),
            };
          }),
        },
      });
    }
  },

  /** Cari hesap ekstresi (satış kayıtları): sipariş başına komisyon, satıcı hakedişi ve ödeme tarihi. Pencere ≤ 15 gün. */
  async *hakedisler(k, _a, baslangic, bitis) {
    for (const [a, b] of pencereler(baslangic, 14, bitis)) {
      for (let sayfa = 0; sayfa < 100; sayfa++) {
        const q = new URLSearchParams({ startDate: String(a.getTime()), endDate: String(b.getTime()), transactionType: "Sale", page: String(sayfa), size: "500" });
        const { veri } = await istek<{
          totalPages: number;
          content: { orderNumber: string | null; shipmentPackageId?: number | null; commissionAmount: number | null; sellerRevenue: number | null; paymentDate: number | null }[];
        }>(k, `finance/che/sellers/${k.saticiId}/settlements?${q}`);
        const liste: Hakedis[] = (veri.content ?? [])
          .filter((x) => x.orderNumber)
          .map((x) => ({
            siparisNo: x.orderNumber!,
            uzakId: x.shipmentPackageId ? String(x.shipmentPackageId) : null,
            komisyonTl: sayi(x.commissionAmount),
            saticiHakedisiTl: sayi(x.sellerRevenue),
            odemeTarihi: x.paymentDate ? new Date(x.paymentDate) : null,
          }));
        yield liste;
        if (sayfa + 1 >= (veri.totalPages ?? 0)) break;
        await bekle(250);
      }
    }
  },

  async *siparisSayfalari(k, _a, baslangic) {
    // Tarih aralığı en fazla 2 hafta; paket son değişiklik tarihine göre sıralanır
    for (const [a, b] of pencereler(baslangic, 14)) {
      for (let sayfa = 0; sayfa < 50; sayfa++) {
        const q = new URLSearchParams({
          startDate: String(a.getTime()),
          endDate: String(b.getTime()),
          page: String(sayfa),
          size: "200",
          orderByField: "PackageLastModifiedDate",
          orderByDirection: "ASC",
        });
        const { veri } = await istek<{ totalPages: number; content: TyPaket[] }>(k, `order/sellers/${k.saticiId}/v2/orders?${q}`);
        yield (veri.content ?? []).map(trendyolPaketi);
        if (sayfa + 1 >= (veri.totalPages ?? 0)) break;
        await bekle(250);
      }
    }
  },
  listeleme: {
    async kategoriAra(k, aranan) {
      return agactaAra("trendyol", async () => {
        const { veri } = await istek<{ categories: { id: number; name: string; subCategories?: unknown[] }[] }>(k, "product/product-categories");
        return yapraklar(veri.categories as never);
      }, aranan);
    },
    async ozellikler(k, kategoriId) {
      const { veri } = await istek<{
        categoryAttributes: { attribute: { id: number; name: string }; required: boolean; allowCustom: boolean; varianter?: boolean; allowMultipleAttributeValues?: boolean; attributeValues?: { id: number; name: string }[] }[];
      }>(k, `product/categories/${encodeURIComponent(kategoriId)}/attributes`, { magaza: true });
      return veri.categoryAttributes.map((a) => ({
        id: String(a.attribute.id),
        ad: a.attribute.name,
        zorunlu: a.required,
        serbest: a.allowCustom,
        coklu: !!a.allowMultipleAttributeValues,
        varyant: !!a.varianter,
        degerler: a.attributeValues?.length ? a.attributeValues.map((d) => ({ id: String(d.id), ad: d.name })) : undefined,
      }));
    },
    async ozellikDegerleri(k, kategoriId, ozellikId) {
      const sonuc: { id: string; ad: string }[] = [];
      for (let sayfa = 0; sayfa < 20; sayfa++) {
        const { veri } = await istek<{ totalPages: number; content: { attributeValueId: number; attributeValueName: string }[] }>(
          k,
          `product/categories/${encodeURIComponent(kategoriId)}/attributes/${encodeURIComponent(ozellikId)}/values?page=${sayfa}&size=1000`,
          { magaza: true },
        );
        sonuc.push(...veri.content.map((d) => ({ id: String(d.attributeValueId), ad: d.attributeValueName })));
        if (sayfa + 1 >= veri.totalPages) break;
      }
      return sonuc;
    },
    async markaAra(k, aranan) {
      const { veri } = await istek<{ id: number; name: string }[]>(k, `product/brands/by-name?name=${encodeURIComponent(aranan)}`);
      return (Array.isArray(veri) ? veri : []).slice(0, 30).map((m) => ({ id: String(m.id), ad: m.name }));
    },
    async gonder(k, girdiler) {
      const { veri } = await istek<{ batchRequestId: string }>(k, `product/sellers/${k.saticiId}/v2/products`, {
        method: "POST",
        magaza: true,
        govde: {
          items: girdiler.map((g) => ({
            barcode: g.barkod.slice(0, 40),
            title: g.baslik.slice(0, 100),
            productMainId: g.anaKod.slice(0, 40),
            brandId: Number(g.markaId),
            categoryId: Number(g.kategoriId),
            quantity: Math.max(0, Math.floor(g.stok)),
            stockCode: g.stokKodu.slice(0, 100),
            dimensionalWeight: g.desi,
            description: g.aciklama.slice(0, 30_000),
            listPrice: Math.max(g.listeFiyatiTl, g.satisFiyatiTl),
            salePrice: g.satisFiyatiTl,
            vatRate: g.kdvOrani,
            deliveryOption: { deliveryDuration: g.hazirlikGun },
            images: g.gorseller.slice(0, 8).map((url) => ({ url })),
            attributes: g.ozellikler.map((o) => (o.degerId ? { attributeId: Number(o.id), attributeValueId: Number(o.degerId) } : { attributeId: Number(o.id), customAttributeValue: o.deger ?? "" })),
          })),
        },
      });
      if (!veri.batchRequestId) throw new KanalHatasi("Trendyol ürün isteğini kuyruğa almadı.");
      return veri.batchRequestId;
    },
    async durum(k, takipId) {
      const { veri } = await istek<{ status?: string; items?: { status: string; failureReasons?: string[]; requestItem?: { barcode?: string; product?: { barcode?: string } } }[] }>(
        k,
        `product/sellers/${k.saticiId}/products/batch-requests/${encodeURIComponent(takipId)}`,
      );
      const satirlar = (veri.items ?? []).map((x) => ({
        barkod: x.requestItem?.barcode ?? x.requestItem?.product?.barcode ?? "",
        durum: (x.status === "SUCCESS" ? "basarili" : x.status === "FAILED" ? "hata" : "bekliyor") as "basarili" | "hata" | "bekliyor",
        hata: x.failureReasons?.length ? x.failureReasons.join("; ").slice(0, 500) : null,
      }));
      return { bitti: veri.status === "COMPLETED" || (satirlar.length > 0 && satirlar.every((x) => x.durum !== "bekliyor")), satirlar };
    },
  },
};
