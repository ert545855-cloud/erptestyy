import "server-only";
import { z } from "zod";
import { bekle, ekOku, jsonIstek, KanalHatasi, sayi, tlKurus, type Kanal, type Kimlik, type OrtakSiparis, type UrunAdayi } from "../kanal";

/**
 * Amazon Türkiye — Selling Partner API (Avrupa bölgesi). Kimlik: Seller Central'da kendi kendine yetkilendirilen
 * (self-authorized) özel uygulamanın LWA Client ID / Secret'ı ve yenileme belirteci (Atzr|…). Erişim belirteci
 * 1 saat geçerlidir; kimliğe yazılır. Siparişler Orders API v2026-01-01 ile (v0 2027'de kalkıyor), ürünler ve
 * stok/fiyat Listings Items API 2021-08-01 ile. Yalnız satıcının gönderdiği (FBM) siparişler alınır; FBA stoku Amazon'dadır.
 */
const KOK = "https://sellingpartnerapi-eu.amazon.com";
const LWA = "https://api.amazon.com/auth/o2/token";
export const AMAZON_TR = "A33AVAJ2PDY3EV";

async function erisim(k: Kimlik, yenile = false): Promise<string> {
  if (!yenile && k.erisim && Number(k.bitis ?? 0) > Date.now() + 5 * 60_000) return k.erisim;
  let r: Response;
  try {
    r = await fetch(LWA, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: k.yenileme!, client_id: k.clientId!, client_secret: k.clientSecret! }).toString(),
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new KanalHatasi("Amazon giriş (LWA) sunucusuna bağlanılamadı.");
  }
  const v = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!r.ok || !v.access_token) {
    if (v.error === "invalid_client") throw new KanalHatasi("Amazon LWA Client ID ya da Client Secret hatalı.", 401);
    if (v.error === "invalid_grant") throw new KanalHatasi("Amazon yenileme belirteci geçersiz ya da iptal edilmiş; Seller Central'da uygulamayı yeniden yetkilendirip yeni belirteci girin.", 401);
    throw new KanalHatasi(`Amazon belirteç vermedi (${v.error_description ?? v.error ?? r.status}).`);
  }
  k.erisim = v.access_token;
  k.bitis = String(Date.now() + (v.expires_in ?? 3600) * 1000);
  return v.access_token;
}

async function api<T>(k: Kimlik, yol: string, init: { method?: string; govde?: unknown } = {}): Promise<T> {
  for (let deneme = 0; ; deneme++) {
    try {
      const { veri } = await jsonIstek<T>("Amazon", `${KOK}${yol}`, { ...init, headers: { "x-amz-access-token": await erisim(k, deneme > 0) } });
      return veri;
    } catch (e) {
      const durum = (e as KanalHatasi).durum;
      if (durum === 403 && deneme === 0) continue; // süresi dolmuş belirteç
      if (durum === 429 && deneme < 4) {
        await bekle(1500 * (deneme + 1));
        continue;
      }
      throw e;
    }
  }
}

type Para = { amount?: string; currencyCode?: string };
const tl = (p?: Para | null) => sayi(p?.amount);

type AmzListing = {
  sku: string;
  summaries?: { marketplaceId: string; asin?: string; productType?: string; itemName?: string; mainImage?: { link?: string } }[];
  offers?: { marketplaceId: string; offerType: string; price?: Para }[];
  fulfillmentAvailability?: { fulfillmentChannelCode: string; quantity?: number }[];
};

type AmzAdres = { name?: string; companyName?: string; addressLine1?: string; addressLine2?: string; addressLine3?: string; city?: string; districtOrCounty?: string; stateOrRegion?: string; postalCode?: string; phone?: string };
type AmzKalem = {
  orderItemId: string;
  quantityOrdered: number;
  product?: { asin?: string; title?: string; sellerSku?: string; price?: { unitPrice?: Para } };
  proceeds?: { proceedsTotal?: Para; breakdowns?: { type: string; subtotal: Para }[] };
};
export type AmzSiparis = {
  orderId: string;
  createdTime: string;
  lastUpdatedTime: string;
  buyer?: { buyerName?: string; buyerEmail?: string; buyerCompanyName?: string };
  recipient?: { deliveryAddress?: AmzAdres };
  proceeds?: { grandTotal?: Para };
  fulfillment?: { fulfillmentStatus?: string; fulfilledBy?: string };
  orderItems: AmzKalem[];
};

const ALINIR = new Set(["UNSHIPPED", "PARTIALLY_SHIPPED", "SHIPPED"]);
/** Ürün dışı tahsilatlar ayrı satıra yazılır */
const EK_TUR: Record<string, string> = { SHIPPING: "Kargo", GIFT_WRAP: "Hediye paketi", COD_FEE: "Kapıda ödeme bedeli" };

export function amazonSiparisi(o: AmzSiparis): OrtakSiparis {
  const a = o.recipient?.deliveryAddress ?? {};
  const durum = o.fulfillment?.fulfillmentStatus ?? "";
  const ek = new Map<string, number>();
  const satirlar = o.orderItems.map((i) => {
    const kirilim = i.proceeds?.breakdowns ?? [];
    let ekToplam = 0;
    for (const b of kirilim) {
      const ad = EK_TUR[b.type];
      if (ad && tl(b.subtotal)) {
        ek.set(ad, (ek.get(ad) ?? 0) + tl(b.subtotal));
        ekToplam += tl(b.subtotal);
      }
    }
    const toplam = i.proceeds?.proceedsTotal ? tl(i.proceeds.proceedsTotal) - ekToplam : tl(i.product?.price?.unitPrice) * i.quantityOrdered;
    return {
      uzakUrunId: i.product?.sellerSku ?? i.product?.asin ?? "",
      uzakVaryasyonId: "",
      sku: i.product?.sellerSku ?? null,
      ad: i.product?.title ?? i.product?.sellerSku ?? "Ürün",
      miktar: i.quantityOrdered,
      toplamTl: Math.round(toplam * 100) / 100,
    };
  });
  // Türkiye adreslerinde stateOrRegion il, city ilçedir
  const il = a.stateOrRegion || a.city || null;
  const ilce = a.stateOrRegion ? a.city || a.districtOrCounty || null : a.districtOrCounty || null;
  const adres = [a.addressLine1, a.addressLine2, a.addressLine3].filter(Boolean).join(" ");
  return {
    uzakId: o.orderId,
    no: o.orderId,
    durum,
    alinir: ALINIR.has(durum),
    tarih: new Date(o.createdTime),
    guncelleme: new Date(o.lastUpdatedTime),
    toplamTl: tl(o.proceeds?.grandTotal) || satirlar.reduce((t, s) => t + s.toplamTl, 0) + [...ek.values()].reduce((t, v) => t + v, 0),
    vergiDahil: true,
    musteri: {
      ad: o.buyer?.buyerName || a.name || "Amazon müşterisi",
      firma: o.buyer?.buyerCompanyName || a.companyName || null,
      eposta: o.buyer?.buyerEmail ?? null,
      telefon: a.phone ?? null,
      adres: adres || null,
      il,
      ilce,
    },
    teslimat: adres ? { ad: a.name || o.buyer?.buyerName || "", telefon: a.phone ?? null, adres, il, ilce, postaKodu: a.postalCode ?? null } : null,
    satirlar,
    ekSatirlar: [...ek].map(([ad, toplamTl]) => ({ ad, toplamTl })),
  };
}

export const amazonKanali: Kanal = {
  platform: "amazon",
  ad: "Amazon Türkiye",
  aciklama: "Amazon.com.tr mağazanız: listelemeler, stok ve fiyat gönderimi, kendi gönderdiğiniz (FBM) siparişler.",
  yardim: [
    "Seller Central → Uygulamalar ve Hizmetler → Uygulama Geliştir sayfasında geliştirici profili oluşturun (bir kez, onay birkaç gün sürebilir).",
    "“Yeni uygulama istemcisi ekle” ile özel (private) bir SP-API uygulaması açın; Ürün Listeleme, Fiyatlandırma, Envanter ve Sipariş rollerini seçin.",
    "Uygulamanın LWA kimlik bilgilerinden Client ID ve Client Secret'ı kopyalayın; “Yetkilendir” düğmesiyle oluşan yenileme belirtecini (Atzr| ile başlar) alın.",
    "Satıcı (Merchant) ID'niz Seller Central → Ayarlar → Hesap Bilgileri → Mağaza Ayrıntıları'nda “Satıcı Kimliği” olarak yazar.",
    "Ürünler Amazon'daki satıcı SKU'su ile ERP stok koduna eşleşir. FBA (Amazon gönderimli) stok ve siparişler alınmaz.",
  ],
  kimlikAlanlari: [
    { ad: "saticiId", etiket: "Satıcı (Merchant) ID", tip: "metin", acik: true },
    { ad: "clientId", etiket: "LWA Client ID", tip: "metin", acik: true, ipucu: "amzn1.application-oa2-client…" },
    { ad: "clientSecret", etiket: "LWA Client Secret", tip: "gizli" },
    { ad: "yenileme", etiket: "Yenileme belirteci (Refresh token)", tip: "gizli", ipucu: "Atzr|…" },
  ],
  kimlikSemasi: z.object({
    saticiId: z.string().trim().regex(/^[A-Z0-9]{8,20}$/, "Satıcı ID büyük harf ve rakamlardan oluşur (ör. A1B2C3D4E5F6G7)"),
    clientId: z.string().trim().startsWith("amzn1.application-oa2-client.", "Client ID amzn1.application-oa2-client. ile başlar").max(200),
    clientSecret: z.string().trim().min(20, "Client Secret'ı girin").max(300),
    yenileme: z.string().trim().startsWith("Atzr|", "Yenileme belirteci Atzr| ile başlar").max(2000),
  }),
  kimlikBirlestir(yeni, eski) {
    if (eski.clientId === yeni.clientId && eski.yenileme === yeni.yenileme && eski.erisim) return { ...yeni, erisim: eski.erisim, bitis: eski.bitis ?? "0" };
    return yeni;
  },
  fiyatGonderir: true,
  siteAdresi: () => "https://sellercentral.amazon.com.tr",

  async baglantiTesti(k) {
    const v = await api<{ payload?: { marketplace?: { id?: string }; participation?: { isParticipating?: boolean }; storeName?: string }[] }>(k, "/sellers/v1/marketplaceParticipations");
    const tr = v.payload?.find((p) => p.marketplace?.id === AMAZON_TR);
    if (!tr?.participation?.isParticipating) throw new KanalHatasi("Bu Amazon hesabı Amazon.com.tr'de satış yapmıyor (Türkiye pazar yeri kaydı yok).");
    return { bilgi: tr.storeName ? `Mağaza: ${tr.storeName}` : "Amazon.com.tr bağlı" };
  },

  async *urunSayfalari(k) {
    let jeton: string | undefined;
    for (let sayfa = 0; sayfa < 2000; sayfa++) {
      const q = new URLSearchParams({ marketplaceIds: AMAZON_TR, includedData: "summaries,offers,fulfillmentAvailability", pageSize: "20" });
      if (jeton) q.set("pageToken", jeton);
      const v = await api<{ items?: AmzListing[]; pagination?: { nextToken?: string } }>(k, `/listings/2021-08-01/items/${encodeURIComponent(k.saticiId!)}?${q}`);
      const adaylar: UrunAdayi[] = (v.items ?? []).map((u) => {
        const ozet = u.summaries?.find((s) => s.marketplaceId === AMAZON_TR) ?? u.summaries?.[0];
        const teklif = u.offers?.find((o) => o.marketplaceId === AMAZON_TR && o.offerType === "B2C");
        const stok = u.fulfillmentAvailability?.find((f) => f.fulfillmentChannelCode === "DEFAULT");
        return {
          uzakUrunId: u.sku,
          uzakVaryasyonId: "",
          sku: u.sku,
          ad: ozet?.itemName ?? u.sku,
          fiyatKurus: tlKurus(teklif?.price?.amount),
          stok: stok?.quantity ?? null,
          gorsel: ozet?.mainImage?.link ?? null,
          uzakEk: JSON.stringify({ asin: ozet?.asin ?? null, tur: ozet?.productType ?? null }),
        };
      });
      yield adaylar;
      jeton = v.pagination?.nextToken;
      if (!jeton) break;
      await bekle(250);
    }
  },

  async stokFiyatGonder(k, _a, degisimler) {
    // Listings Items API toplu yazım sunmaz: SKU başına PATCH (saniyede 5 istek sınırı)
    const hatalar: string[] = [];
    for (const [i, d] of degisimler.entries()) {
      if (!d.sku) continue;
      const patches: unknown[] = [];
      if (d.stok !== undefined) patches.push({ op: "replace", path: "/attributes/fulfillment_availability", value: [{ fulfillment_channel_code: "DEFAULT", quantity: d.stok }] });
      if (d.fiyatKurus !== undefined)
        patches.push({
          op: "replace",
          path: "/attributes/purchasable_offer",
          value: [{ marketplace_id: AMAZON_TR, currency: "TRY", our_price: [{ schedule: [{ value_with_tax: d.fiyatKurus / 100 }] }] }],
        });
      if (!patches.length) continue;
      if (i > 0) await bekle(220);
      const v = await api<{ status?: string; issues?: { message?: string; severity?: string }[] }>(
        k,
        `/listings/2021-08-01/items/${encodeURIComponent(k.saticiId!)}/${encodeURIComponent(d.sku)}?marketplaceIds=${AMAZON_TR}`,
        { method: "PATCH", govde: { productType: String(ekOku(d.uzakEk).tur ?? "PRODUCT"), patches } },
      );
      if (v.status === "INVALID") hatalar.push(`${d.sku}: ${v.issues?.find((x) => x.severity === "ERROR")?.message ?? "reddedildi"}`);
    }
    if (hatalar.length) throw new KanalHatasi(`Amazon ${hatalar.length} ürünü kabul etmedi — ${hatalar.slice(0, 3).join("; ")}`);
  },

  async *siparisSayfalari(k, _a, baslangic) {
    // Amazon en yeni 2 dakikayı sorgulatmaz; 2 yıldan eski sipariş zaten dönmez
    const sinir = Date.now() - 3 * 60_000;
    const bas = new Date(Math.min(baslangic.getTime(), sinir));
    let jeton: string | undefined;
    for (let sayfa = 0; sayfa < 500; sayfa++) {
      const q = new URLSearchParams({
        marketplaceIds: AMAZON_TR,
        fulfilledBy: "MERCHANT",
        includedData: "BUYER,RECIPIENT,PROCEEDS,FULFILLMENT",
        maxResultsPerPage: "100",
      });
      if (jeton) q.set("paginationToken", jeton);
      else q.set("lastUpdatedAfter", bas.toISOString());
      const v = await api<{ orders?: AmzSiparis[]; pagination?: { nextToken?: string } }>(k, `/orders/2026-01-01/orders?${q}`);
      const liste = (v.orders ?? []).map(amazonSiparisi);
      if (liste.length) yield liste;
      jeton = v.pagination?.nextToken;
      if (!jeton) break;
      await bekle(1000);
    }
  },
};
