import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { bekle, jsonIstek, KanalHatasi, parcala, sayi, tlKurus, type Kanal, type Kimlik, type OrtakSiparis, type UrunAdayi } from "../kanal";

/**
 * Shopify Admin GraphQL API. Kimlik: mağaza alt alan adı + özel uygulamanın Admin API erişim belirteci (shpat_…).
 * Stok tek bir konuma (bağlanırken seçilen ilk etkin konum) yazılır; stok kalemi kimliği eşleşmeye kaydedilir.
 */
const SURUM = "2026-07";

const alanAdi = (k: Kimlik) => `${k.magaza}.myshopify.com`;

/**
 * Erişim belirteci: eski "özel uygulama" (shpat_…, süresiz) ya da 1 Ocak 2026'dan sonra Dev Dashboard'da açılan
 * uygulamanın Client ID / Secret'ı ile client_credentials (24 saatlik). Belirteç kimliğe yazılır, çekirdek saklar.
 */
async function erisim(k: Kimlik, yenile = false): Promise<string> {
  if (!k.clientId) return k.token!;
  if (!yenile && k.erisim && Number(k.bitis ?? 0) > Date.now() + 10 * 60_000) return k.erisim;
  let r: Response;
  try {
    r = await fetch(`https://${alanAdi(k)}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: k.clientId, client_secret: k.clientSecret! }).toString(),
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new KanalHatasi("Shopify yetki sunucusuna bağlanılamadı.");
  }
  const v = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!r.ok || !v.access_token) {
    throw new KanalHatasi(
      v.error === "invalid_client" || r.status === 401
        ? "Shopify Client ID / Secret hatalı ya da uygulama mağazaya yüklenmemiş (Dev Dashboard'da uygulamayı mağazanıza yükleyin)."
        : `Shopify belirteç vermedi (${v.error_description ?? v.error ?? r.status}).`,
      401,
    );
  }
  k.erisim = v.access_token;
  k.bitis = String(Date.now() + (v.expires_in ?? 86_399) * 1000);
  return k.erisim;
}

async function gql<T>(k: Kimlik, sorgu: string, degiskenler: Record<string, unknown> = {}): Promise<T> {
  for (let deneme = 0; ; deneme++) {
    let yanit: { veri: { data?: T; errors?: { message: string; extensions?: { code?: string } }[] } };
    try {
      yanit = await jsonIstek<{ data?: T; errors?: { message: string; extensions?: { code?: string } }[] }>(
        "Shopify",
        `https://${alanAdi(k)}/admin/api/${SURUM}/graphql.json`,
        { method: "POST", headers: { "X-Shopify-Access-Token": await erisim(k, deneme > 0 && !!k.clientId) }, govde: { query: sorgu, variables: degiskenler } },
      );
    } catch (e) {
      // Süresi dolmuş client_credentials belirteci: bir kez yenile
      if ((e as KanalHatasi).durum === 401 && k.clientId && deneme === 0) continue;
      throw e;
    }
    const { veri } = yanit;
    if (veri.errors?.length) {
      if (veri.errors.some((e) => e.extensions?.code === "THROTTLED") && deneme < 3) {
        await bekle(2000 * (deneme + 1));
        continue;
      }
      const m = veri.errors[0]!.message;
      if (/access denied|required access/i.test(m)) throw new KanalHatasi(`Shopify izni eksik: ${m.slice(0, 200)} (uygulamaya ürün, stok ve sipariş okuma/yazma izinlerini verin).`);
      throw new KanalHatasi(`Shopify hata verdi: ${m.slice(0, 200)}`);
    }
    if (!veri.data) throw new KanalHatasi("Shopify boş yanıt verdi.");
    return veri.data;
  }
}

function kullaniciHatalari(r: { userErrors?: { field?: string[] | null; message: string }[] } | null | undefined) {
  if (r?.userErrors?.length) throw new KanalHatasi(`Shopify kaydı reddetti: ${r.userErrors.map((e) => e.message).join("; ").slice(0, 300)}`);
}

type Para = { shopMoney: { amount: string } };
type ShSiparis = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  displayFinancialStatus: string | null;
  taxesIncluded: boolean;
  email: string | null;
  phone: string | null;
  note: string | null;
  currentTotalPriceSet: Para;
  customer: { displayName: string | null } | null;
  billingAddress: { name: string | null; company: string | null; address1: string | null; address2: string | null; city: string | null; province: string | null; zip: string | null; phone: string | null } | null;
  shippingAddress?: { name: string | null; address1: string | null; address2: string | null; city: string | null; province: string | null; zip: string | null; phone: string | null } | null;
  lineItems: {
    nodes: {
      name: string;
      sku: string | null;
      quantity: number;
      product: { id: string } | null;
      variant: { id: string; barcode: string | null } | null;
      discountedTotalSet: Para;
      taxLines: { rate: number | null; priceSet: Para }[];
    }[];
  };
  shippingLines: { nodes: { title: string; discountedPriceSet: Para; taxLines: { rate: number | null; priceSet: Para }[] }[] };
};

const ALINAN = new Set(["PAID", "PARTIALLY_PAID", "PARTIALLY_REFUNDED", "AUTHORIZED"]);
const vergi = (t: { priceSet: Para }[]) => t.reduce((s, x) => s + sayi(x.priceSet.shopMoney.amount), 0);
const oran = (t: { rate: number | null }[]) => (t[0]?.rate != null ? Math.round(t[0].rate * 10000) / 100 : null);

export function shopifySiparisi(s: ShSiparis): OrtakSiparis {
  const f = s.billingAddress;
  return {
    uzakId: s.id,
    no: s.name.replace(/^#/, ""),
    durum: s.cancelledAt ? "CANCELLED" : (s.displayFinancialStatus ?? "PENDING"),
    alinir: !s.cancelledAt && ALINAN.has(s.displayFinancialStatus ?? ""),
    tarih: new Date(s.createdAt),
    guncelleme: new Date(s.updatedAt),
    toplamTl: sayi(s.currentTotalPriceSet.shopMoney.amount),
    vergiDahil: s.taxesIncluded,
    musteri: {
      ad: f?.name || s.customer?.displayName || "",
      firma: f?.company ?? null,
      eposta: s.email,
      telefon: f?.phone ?? s.phone,
      adres: [f?.address1, f?.address2, f?.zip].filter(Boolean).join(" "),
      il: f?.province || f?.city || null,
      ilce: f?.province ? f.city : null,
    },
    teslimat: s.shippingAddress?.address1
      ? {
          ad: s.shippingAddress.name || f?.name || "",
          telefon: s.shippingAddress.phone || f?.phone || s.phone,
          adres: [s.shippingAddress.address1, s.shippingAddress.address2].filter(Boolean).join(" "),
          il: s.shippingAddress.province || s.shippingAddress.city,
          ilce: s.shippingAddress.province ? s.shippingAddress.city : null,
          postaKodu: s.shippingAddress.zip,
        }
      : null,
    satirlar: s.lineItems.nodes.map((l) => ({
      uzakUrunId: l.product?.id ?? "",
      uzakVaryasyonId: l.variant?.id ?? "",
      sku: l.sku,
      barkod: l.variant?.barcode ?? null,
      ad: l.name,
      miktar: l.quantity,
      toplamTl: sayi(l.discountedTotalSet.shopMoney.amount),
      vergiTl: vergi(l.taxLines),
      kdvOrani: oran(l.taxLines),
    })),
    ekSatirlar: s.shippingLines.nodes.map((x) => ({
      ad: `Kargo: ${x.title}`,
      toplamTl: sayi(x.discountedPriceSet.shopMoney.amount),
      vergiTl: vergi(x.taxLines),
      kdvOrani: oran(x.taxLines),
    })),
    not: s.note ? `Müşteri notu: ${s.note}` : null,
  };
}

const URUN_SORGUSU = `query Urunler($sonra: String) {
  products(first: 50, after: $sonra, query: "status:active") {
    pageInfo { hasNextPage endCursor }
    nodes {
      id title
      featuredMedia { preview { image { url } } }
      variants(first: 100) {
        nodes { id title sku barcode price inventoryQuantity inventoryItem { id tracked } }
      }
    }
  }
}`;

const SIPARIS_SORGUSU = `query Siparisler($sonra: String, $q: String) {
  orders(first: 50, after: $sonra, query: $q, sortKey: UPDATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes {
      id name createdAt updatedAt cancelledAt displayFinancialStatus taxesIncluded email phone note
      currentTotalPriceSet { shopMoney { amount } }
      customer { displayName }
      billingAddress { name company address1 address2 city province zip phone }
      shippingAddress { name address1 address2 city province zip phone }
      lineItems(first: 100) {
        nodes {
          name sku quantity
          product { id }
          variant { id barcode }
          discountedTotalSet { shopMoney { amount } }
          taxLines { rate priceSet { shopMoney { amount } } }
        }
      }
      shippingLines(first: 10) {
        nodes { title discountedPriceSet { shopMoney { amount } } taxLines { rate priceSet { shopMoney { amount } } } }
      }
    }
  }
}`;

export const shopifyKanali: Kanal = {
  platform: "shopify",
  ad: "Shopify",
  aciklama: "Shopify mağazanız: ürün ve varyantlar, tek konum stoğu, fiyat ve ödenmiş siparişler.",
  yardim: [
    "Shopify'da (2026'dan beri) dev.shopify.com → Dev Dashboard → Uygulama oluştur'a girin; uygulama mağazanızın bulunduğu aynı kuruluşta olmalı.",
    "Sürüm ayarlarında Admin API izinlerini seçin: read/write_products, read/write_inventory, read_orders, read_locations; sürümü yayınlayıp uygulamayı mağazanıza yükleyin.",
    "Ayarlar'daki Client ID ve Client Secret'ı ve mağaza alt alan adını (magazam.myshopify.com'daki \"magazam\") buraya girin.",
    "2026'dan önce açılmış eski bir özel uygulamanız varsa Client alanlarını boş bırakıp shpat_… erişim belirtecini girebilirsiniz.",
  ],
  kimlikAlanlari: [
    { ad: "magaza", etiket: "Mağaza alt alan adı", tip: "metin", acik: true, ipucu: "magazam (magazam.myshopify.com)" },
    { ad: "clientId", etiket: "Client ID (Dev Dashboard)", tip: "metin", acik: true, istegeBagli: true },
    { ad: "clientSecret", etiket: "Client Secret", tip: "gizli", istegeBagli: true },
    { ad: "token", etiket: "ya da eski erişim belirteci (shpat_…)", tip: "gizli", ipucu: "shpat_…", istegeBagli: true },
  ],
  kimlikSemasi: z
    .object({
      magaza: z
        .string()
        .trim()
        .toLowerCase()
        .transform((v) => v.replace(/^https?:\/\//, "").replace(/\.myshopify\.com.*$/, "").replace(/\/.*$/, ""))
        .pipe(z.string().regex(/^[a-z0-9][a-z0-9-]{1,60}$/, "Mağaza alt alan adı geçersiz (ör. magazam).")),
      clientId: z.string().trim().max(100).default(""),
      clientSecret: z.string().trim().max(200).default(""),
      token: z.string().trim().default(""),
    })
    .superRefine((v, c) => {
      if (v.clientId) {
        if (!/^[a-f0-9]{16,64}$/i.test(v.clientId)) c.addIssue({ code: "custom", path: ["clientId"], message: "Client ID geçersiz görünüyor." });
        if (v.clientSecret.length < 16) c.addIssue({ code: "custom", path: ["clientSecret"], message: "Client Secret girin." });
      } else if (!/^shp(at|ca|pa)_[a-f0-9]{20,64}$/i.test(v.token)) {
        c.addIssue({ code: "custom", path: ["clientId"], message: "Client ID ve Secret girin (ya da eski shpat_ belirtecini)." });
      }
    })
    .transform((v): Kimlik => (v.clientId ? { magaza: v.magaza, clientId: v.clientId, clientSecret: v.clientSecret } : { magaza: v.magaza, token: v.token })),
  kimlikBirlestir(yeni, eski) {
    // Aynı uygulamanın geçerli belirteci korunur
    if (yeni.clientId && eski.clientId === yeni.clientId && eski.magaza === yeni.magaza && eski.erisim) return { ...yeni, erisim: eski.erisim, bitis: eski.bitis ?? "0" };
    return yeni;
  },
  fiyatGonderir: true,
  siteAdresi: (k) => `https://${alanAdi(k)}`,

  async baglantiTesti(k) {
    const d = await gql<{ shop: { name: string; currencyCode: string }; locations: { nodes: { id: string; name: string; isActive: boolean }[] } }>(
      k,
      `{ shop { name currencyCode } locations(first: 10) { nodes { id name isActive } } }`,
    );
    const konum = d.locations.nodes.find((l) => l.isActive) ?? d.locations.nodes[0];
    if (!konum) throw new KanalHatasi("Shopify mağazasında stok konumu bulunamadı.");
    return { bilgi: `${d.shop.name} · ${d.shop.currencyCode} · stok konumu: ${konum.name}`, ayarlar: { konumId: konum.id, konumAdi: konum.name } };
  },

  async *urunSayfalari(k) {
    let sonra: string | null = null;
    for (let i = 0; i < 200; i++) {
      type Yanit = {
        products: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
          nodes: {
            id: string;
            title: string;
            featuredMedia: { preview: { image: { url: string } | null } | null } | null;
            variants: { nodes: { id: string; title: string; sku: string | null; barcode: string | null; price: string; inventoryQuantity: number | null; inventoryItem: { id: string; tracked: boolean } }[] };
          }[];
        };
      };
      const d: Yanit = await gql<Yanit>(k, URUN_SORGUSU, { sonra });
      const adaylar: UrunAdayi[] = [];
      for (const p of d.products.nodes) {
        for (const v of p.variants.nodes) {
          adaylar.push({
            uzakUrunId: p.id,
            uzakVaryasyonId: v.id,
            sku: v.sku ?? "",
            barkod: v.barcode,
            ad: v.title && v.title !== "Default Title" ? `${p.title} - ${v.title}` : p.title,
            fiyatKurus: tlKurus(v.price),
            stok: v.inventoryItem.tracked ? v.inventoryQuantity : null,
            gorsel: p.featuredMedia?.preview?.image?.url ?? null,
            uzakEk: v.inventoryItem.id,
          });
        }
      }
      yield adaylar;
      if (!d.products.pageInfo.hasNextPage) break;
      sonra = d.products.pageInfo.endCursor;
    }
  },

  async stokFiyatGonder(k, ayarlar, degisimler) {
    const stoklar = degisimler.filter((d) => d.stok !== undefined && d.uzakEk);
    if (stoklar.length) {
      const konumId = typeof ayarlar.konumId === "string" ? ayarlar.konumId : null;
      if (!konumId) throw new KanalHatasi("Shopify stok konumu bilinmiyor; bağlantı ayarlarını yeniden kaydedin.");
      for (const p of parcala(stoklar, 100)) {
        const d = await gql<{ inventorySetQuantities: { userErrors: { field: string[] | null; message: string }[] } }>(
          k,
          `mutation StokAyarla($input: InventorySetQuantitiesInput!, $anahtar: String!) {
            inventorySetQuantities(input: $input) @idempotent(key: $anahtar) { userErrors { field message } }
          }`,
          {
            anahtar: randomUUID(),
            input: {
              name: "available",
              reason: "correction",
              referenceDocumentUri: "logistics://swipeverse-erp/stok",
              quantities: p.map((x) => ({ inventoryItemId: x.uzakEk, locationId: konumId, quantity: x.stok, changeFromQuantity: null })),
            },
          },
        );
        kullaniciHatalari(d.inventorySetQuantities);
      }
    }
    const fiyatlar = degisimler.filter((d) => d.fiyatKurus !== undefined);
    const urunler = new Map<string, typeof fiyatlar>();
    for (const d of fiyatlar) urunler.set(d.uzakUrunId, [...(urunler.get(d.uzakUrunId) ?? []), d]);
    for (const [urunId, liste] of urunler) {
      const d = await gql<{ productVariantsBulkUpdate: { userErrors: { field: string[] | null; message: string }[] } }>(
        k,
        `mutation FiyatAyarla($urunId: ID!, $varyantlar: [ProductVariantsBulkInput!]!) {
          productVariantsBulkUpdate(productId: $urunId, variants: $varyantlar) { userErrors { field message } }
        }`,
        { urunId, varyantlar: liste.map((x) => ({ id: x.uzakVaryasyonId, price: (x.fiyatKurus! / 100).toFixed(2) })) },
      );
      kullaniciHatalari(d.productVariantsBulkUpdate);
    }
  },

  async *siparisSayfalari(k, _a, baslangic) {
    let sonra: string | null = null;
    const q = `updated_at:>'${baslangic.toISOString()}'`;
    for (let i = 0; i < 40; i++) {
      type Yanit = { orders: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: ShSiparis[] } };
      const d: Yanit = await gql<Yanit>(k, SIPARIS_SORGUSU, { sonra, q });
      yield d.orders.nodes.map(shopifySiparisi);
      if (!d.orders.pageInfo.hasNextPage) break;
      sonra = d.orders.pageInfo.endCursor;
    }
  },
};
