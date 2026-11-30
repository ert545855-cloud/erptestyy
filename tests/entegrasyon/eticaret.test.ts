/**
 * E-TİCARET (ortak satış kanalı çekirdeği) ve SİTE İZLEME — sahte WooCommerce, Trendyol, Hepsiburada, N11 ve
 * Shopify API'leriyle uçtan uca: ürün aktarma/eşleştirme, stok/fiyat gönderme, sipariş alma (tekrar alınmaz),
 * kiracı izolasyonu ve SSRF koruması.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type postgres from "postgres";
import { testDbVar, veritabaniniHazirla } from "../yardimci/veritabani";
import { wooSiparisi } from "@/modules/eticaret/kanallar/woocommerce";

// Mağaza adı genel bir IP'ye çözülsün (gerçek DNS'e gidilmez)
vi.mock("node:dns/promises", () => ({ lookup: async () => [{ address: "93.184.216.34", family: 4 }] }));

const d = testDbVar ? describe : describe.skip;

/* ---------------------------- Sahte WooCommerce ---------------------------- */
const gonderilenler: { yol: string; govde: unknown }[] = [];
const URUNLER = [
  { id: 11, name: "Kahve Kupası", type: "simple", status: "publish", sku: "KUPA-1", price: "120.00", regular_price: "120.00", manage_stock: true, stock_quantity: 7, images: [] },
  { id: 12, name: "Tişört", type: "variable", status: "publish", sku: "", price: "300", regular_price: "300", manage_stock: false, stock_quantity: null, images: [] },
  { id: 13, name: "Hediye seti", type: "grouped", status: "publish", sku: "", price: "0", regular_price: "0", manage_stock: false, stock_quantity: null },
];
const VARYASYONLAR = [
  { id: 121, sku: "TS-S", price: "300", regular_price: "300", manage_stock: true, stock_quantity: 3, attributes: [{ name: "Beden", option: "S" }] },
  { id: 122, sku: "TS-M", price: "300", regular_price: "300", manage_stock: true, stock_quantity: 4, attributes: [{ name: "Beden", option: "M" }] },
];
const simdi = new Date().toISOString().slice(0, 19);
const siparis = (id: number, durum: string, vergili = false) => ({
  id,
  number: String(1000 + id),
  status: durum,
  currency: "TRY",
  date_created_gmt: simdi,
  date_modified_gmt: simdi,
  total: vergili ? "264.00" : "290.00",
  total_tax: vergili ? "44.00" : "0.00",
  prices_include_tax: false,
  payment_method_title: "Kredi kartı",
  billing: { first_name: "Ayşe", last_name: "Demir", company: "", email: "Ayse@Ornek.com", phone: "05551112233", address_1: "Moda Cad. 1", address_2: "", city: "İstanbul", state: "TR34", postcode: "34710" },
  line_items: [{ id: 1, name: "Kahve Kupası", product_id: 11, variation_id: 0, sku: "KUPA-1", quantity: 2, total: vergili ? "200.00" : "240.00", total_tax: vergili ? "40.00" : "0.00" }],
  shipping_lines: [{ method_title: "Yurtiçi Kargo", total: vergili ? "20.00" : "50.00", total_tax: vergili ? "4.00" : "0.00" }],
  fee_lines: [],
});
let SIPARISLER: unknown[] = [];

function sahteWoo(url: string, init?: RequestInit): Response {
  const u = new URL(url);
  const yol = u.pathname.replace(/^.*\/wc\/v3\//, "");
  const json = (v: unknown, sayfa = 1) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json", "x-wp-totalpages": String(sayfa) } });
  if ((init?.headers as Record<string, string>)?.Authorization !== `Basic ${Buffer.from("ck_" + "a".repeat(40) + ":cs_" + "b".repeat(40)).toString("base64")}`) {
    return new Response(JSON.stringify({ code: "woocommerce_rest_cannot_view", message: "Yetkisiz" }), { status: 401 });
  }
  if (init?.method === "POST") {
    gonderilenler.push({ yol, govde: JSON.parse(String(init.body)) });
    return json({ update: [] });
  }
  if (yol === "products") return json(u.searchParams.get("page") === "1" ? (u.searchParams.get("per_page") === "1" ? URUNLER.slice(0, 1) : URUNLER) : []);
  if (yol === "products/12/variations") return json(VARYASYONLAR);
  if (yol === "settings/general/woocommerce_currency") return json({ value: "TRY" });
  if (yol === "orders") return json(u.searchParams.get("page") === "1" ? SIPARISLER : []);
  return new Response("{}", { status: 404 });
}

/* ---------------------------- Sahte pazaryerleri ---------------------------- */
const json = (v: unknown, durum = 200) => new Response(JSON.stringify(v), { status: durum, headers: { "content-type": "application/json" } });
const basic = (a: string, b: string) => `Basic ${Buffer.from(`${a}:${b}`).toString("base64")}`;
const ms = Date.now();

function sahteTrendyol(u: URL, init?: RequestInit): Response {
  const h = init?.headers as Record<string, string>;
  if (h.Authorization !== basic("tykey1234", "tysecret1234") || h["User-Agent"] !== "777 - SelfIntegration") return new Response("{}", { status: 401 });
  const yol = u.pathname.replace("/integration/", "");
  if (init?.method === "POST") {
    gonderilenler.push({ yol: `ty:${yol}`, govde: JSON.parse(String(init.body)) });
    return json({ batchRequestId: "b1" });
  }
  if (yol === "product/sellers/777/products/approved")
    return json({
      totalElements: 2,
      totalPages: 1,
      page: 0,
      content: [
        { contentId: 501, title: "Kahve Kupası", images: [{ url: "https://cdn.ty/k.jpg" }], variants: [{ barcode: "8690000000011", stockCode: "KUPA-1", price: { salePrice: 125, listPrice: 150 }, stock: { quantity: 9 }, vatRate: 20 }] },
        { contentId: 502, title: "Termos", variants: [{ barcode: "8690000000028", stockCode: "TERMOS-1", price: { salePrice: 400, listPrice: 400 }, stock: { quantity: 2 }, vatRate: 20 }] },
      ],
    });
  if (yol === "finance/che/sellers/777/settlements") {
    if (u.searchParams.get("transactionType") !== "Sale" || u.searchParams.get("page") !== "0") return json({ totalPages: 1, content: [] });
    // Sipariş satır satır gelir; 15 günlük her pencerede aynı kayıt dönmesin diye yalnız son pencerede ver
    if (Number(u.searchParams.get("endDate")) < Date.now() - 60_000) return json({ totalPages: 1, content: [] });
    return json({
      totalPages: 1,
      content: [
        { orderNumber: "TY-1", shipmentPackageId: 9001, commissionAmount: 20.25, sellerRevenue: 114.75, paymentDate: ms + 10 * 86_400_000 },
        { orderNumber: "TY-1", shipmentPackageId: 9001, commissionAmount: 20.25, sellerRevenue: 114.75, paymentDate: ms + 10 * 86_400_000 },
        { orderNumber: null, commissionAmount: null, sellerRevenue: null, paymentDate: null },
      ],
    });
  }
  if (yol === "order/sellers/777/v2/orders")
    return json({
      totalPages: 1,
      content: [
        {
          shipmentPackageId: 9001,
          orderNumber: "TY-1",
          status: "Created",
          customerFirstName: "Can",
          customerLastName: "Öz",
          customerEmail: "pf+abc@trendyolmail.com",
          invoiceAddress: { fullName: "Can Öz", address1: "Bağdat Cad. 5", city: "İstanbul", district: "Kadıköy" },
          lines: [{ productName: "Kahve Kupası", barcode: "8690000000011", stockCode: "KUPA-1", contentId: 501, quantity: 2, lineGrossAmount: 150, lineSellerDiscount: 15, lineTyDiscount: 0, lineUnitPrice: 135, vatRate: 20 }],
          packageTotalPrice: 270,
          orderDate: ms,
          lastModifiedDate: ms,
        },
        { shipmentPackageId: 9002, orderNumber: "TY-2", status: "Cancelled", lines: [{ productName: "Termos", barcode: "8690000000028", quantity: 1, lineGrossAmount: 400, vatRate: 20 }], packageTotalPrice: 400, orderDate: ms, lastModifiedDate: ms },
      ],
    });
  return new Response("{}", { status: 404 });
}

const HB_MERCHANT = "11111111-2222-3333-4444-555555555555";
function sahteHepsiburada(u: URL, init?: RequestInit): Response {
  const h = init?.headers as Record<string, string>;
  if (h.Authorization !== basic(HB_MERCHANT, "hbsifre123") || h["User-Agent"] !== "swipeverse_dev") return new Response("{}", { status: 401 });
  if (init?.method === "POST") {
    gonderilenler.push({ yol: `hb:${u.pathname}`, govde: JSON.parse(String(init.body)) });
    return json({ id: "yukleme-1" });
  }
  if (u.hostname.startsWith("listing-external") && u.pathname === `/listings/merchantid/${HB_MERCHANT}`)
    return json({ totalCount: 1, limit: 100, offset: 0, listings: [{ hepsiburadaSku: "HBV0001", merchantSku: "TS-S", availableStock: 3, price: 310 }] });
  if (u.hostname.startsWith("oms-external") && u.pathname === `/orders/merchantId/${HB_MERCHANT}`) {
    if (u.searchParams.get("offset") !== "0" || !u.searchParams.get("begindate")) return json({ totalCount: 2, items: [] });
    const kalem = (id: string, sku: string, hb: string, tutar: number) => ({
      id,
      orderNumber: "HB-77",
      orderDate: new Date(ms).toISOString(),
      status: "Open",
      hepsiburadaSku: hb,
      merchantSku: sku,
      productName: `Ürün ${sku}`,
      quantity: 1,
      totalPrice: { currency: "TRY", amount: tutar },
      vatRate: 20,
      customerName: "Elif Ak",
    });
    return json({ totalCount: 2, limit: 100, offset: 0, items: [kalem("k1", "TS-S", "HBV0001", 310), kalem("k2", "YOK-1", "HBV9999", 90)] });
  }
  return new Response("{}", { status: 404 });
}

function sahteN11(u: URL, init?: RequestInit): Response {
  const h = init?.headers as Record<string, string>;
  if (h.appkey !== "n11anahtar1" || h.appsecret !== "n11sifre1") return new Response("{}", { status: 401 });
  if (init?.method === "POST") {
    gonderilenler.push({ yol: `n11:${u.pathname}`, govde: JSON.parse(String(init.body)) });
    return json({ id: 5, status: "IN_QUEUE" });
  }
  if (u.pathname === "/ms/product-query")
    return json({ totalElements: 1, totalPages: 1, last: true, content: [{ n11ProductId: 3001, stockCode: "TS-M", title: "Tişört M", barcode: null, salePrice: 290, listPrice: 350, quantity: 4, vatRate: 20 }] });
  if (u.pathname === "/rest/delivery/v1/shipmentPackages")
    return json({
      totalPages: 1,
      content: [
        {
          id: 444,
          orderNumber: "N11-9",
          shipmentPackageStatus: "Created",
          customerfullName: "Deniz Su",
          customerEmail: "deniz@ornek.com",
          billingAddress: { fullName: "Deniz Su", address: "Atatürk Cd.", city: "İzmir", district: "Konak" },
          lines: [{ quantity: 1, productName: "Tişört M", stockCode: "TS-M", productId: 3001, price: 290, dueAmount: 290, sellerInvoiceAmount: 290, vatRate: 20 }],
          totalAmount: 290,
          createdDate: ms,
          lastModifiedDate: ms,
        },
      ],
    });
  return new Response("{}", { status: 404 });
}

const shopifyIstekleri: { sorgu: string; degiskenler: Record<string, unknown> }[] = [];
function sahteShopify(u: URL, init?: RequestInit): Response {
  const h = init?.headers as Record<string, string>;
  if (u.hostname === "kahveci.myshopify.com" && u.pathname === "/admin/oauth/access_token") {
    const p = new URLSearchParams(String(init?.body));
    if (p.get("grant_type") !== "client_credentials" || p.get("client_id") !== "a".repeat(32) || p.get("client_secret") !== "shpss_" + "s".repeat(32)) return json({ error: "invalid_client" }, 401);
    return json({ access_token: "shpat_cc_erisim", scope: "read_products", expires_in: 86399 });
  }
  if (u.hostname !== "kahveci.myshopify.com" || !["shpat_" + "c".repeat(32), "shpat_cc_erisim"].includes(h["X-Shopify-Access-Token"]!)) return new Response("{}", { status: 401 });
  const { query, variables } = JSON.parse(String(init?.body)) as { query: string; variables: Record<string, unknown> };
  shopifyIstekleri.push({ sorgu: query, degiskenler: variables });
  const para = (v: string) => ({ shopMoney: { amount: v } });
  if (query.includes("inventorySetQuantities")) return json({ data: { inventorySetQuantities: { userErrors: [] } } });
  if (query.includes("productVariantsBulkUpdate")) return json({ data: { productVariantsBulkUpdate: { userErrors: [] } } });
  if (query.includes("locations(")) return json({ data: { shop: { name: "Kahveci", currencyCode: "TRY" }, locations: { nodes: [{ id: "gid://shopify/Location/1", name: "Depo", isActive: true }] } } });
  if (query.includes("products("))
    return json({
      data: {
        products: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: [
            {
              id: "gid://shopify/Product/10",
              title: "Kahve Kupası",
              featuredMedia: null,
              variants: { nodes: [{ id: "gid://shopify/ProductVariant/100", title: "Default Title", sku: "KUPA-1", barcode: null, price: "130.00", inventoryQuantity: 6, inventoryItem: { id: "gid://shopify/InventoryItem/1000", tracked: true } }] },
            },
          ],
        },
      },
    });
  if (query.includes("orders("))
    return json({
      data: {
        orders: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: [
            {
              id: "gid://shopify/Order/1",
              name: "#1001",
              createdAt: new Date(ms).toISOString(),
              updatedAt: new Date(ms).toISOString(),
              cancelledAt: null,
              displayFinancialStatus: "PAID",
              taxesIncluded: true,
              email: "mert@ornek.com",
              phone: null,
              note: null,
              currentTotalPriceSet: para("310.00"),
              customer: { displayName: "Mert Kara" },
              billingAddress: { name: "Mert Kara", company: null, address1: "Cumhuriyet Cd.", address2: null, city: "Çankaya", province: "Ankara", zip: "06100", phone: null },
              lineItems: { nodes: [{ name: "Kahve Kupası", sku: "KUPA-1", quantity: 2, product: { id: "gid://shopify/Product/10" }, variant: { id: "gid://shopify/ProductVariant/100", barcode: null }, discountedTotalSet: para("260.00"), taxLines: [{ rate: 0.2, priceSet: para("43.33") }] }] },
              shippingLines: { nodes: [{ title: "Standart", discountedPriceSet: para("50.00"), taxLines: [{ rate: 0.2, priceSet: para("8.33") }] }] },
            },
            {
              id: "gid://shopify/Order/2",
              name: "#1002",
              createdAt: new Date(ms).toISOString(),
              updatedAt: new Date(ms).toISOString(),
              cancelledAt: null,
              displayFinancialStatus: "PENDING",
              taxesIncluded: true,
              email: null,
              phone: null,
              note: null,
              currentTotalPriceSet: para("100.00"),
              customer: null,
              billingAddress: null,
              lineItems: { nodes: [] },
              shippingLines: { nodes: [] },
            },
          ],
        },
      },
    });
  return json({ errors: [{ message: "Bilinmeyen sorgu" }] });
}

function sahteAg(url: string, init?: RequestInit): Response {
  const u = new URL(url);
  if (u.hostname === "magaza.ornek.com") return sahteWoo(url, init);
  if (u.hostname === "apigw.trendyol.com") return sahteTrendyol(u, init);
  if (u.hostname.endsWith("hepsiburada.com")) return sahteHepsiburada(u, init);
  if (u.hostname === "api.n11.com") return sahteN11(u, init);
  if (u.hostname.endsWith(".myshopify.com")) return sahteShopify(u, init);
  return new Response("{}", { status: 404 });
}

d("e-ticaret ve site izleme", () => {
  let ham: postgres.Sql;
  let A: { firmaId: string; kullaniciId: string };
  let B: { firmaId: string; kullaniciId: string };
  let db: typeof import("@/db");
  let s: typeof import("@/db/schema");
  let woo: typeof import("@/modules/eticaret/cekirdek");
  let kanallar: typeof import("@/modules/eticaret/kanallar");
  let wooKanal: import("@/modules/eticaret/kanal").Kanal;
  let stok: typeof import("@/modules/stok/servis");
  let stokSema: typeof import("@/modules/stok/sema");
  let magaza: import("@/modules/eticaret/cekirdek").Magaza;

  const paket = { kod: "pro", ad: "Pro", moduller: ["stok", "cari", "satis", "kasa", "raporlar", "eklentiler"], kullaniciLimiti: 5, urunLimiti: 5000, depoLimiti: 1 };
  const vtA: import("@/modules/eticaret/cekirdek").Vt = (fn) => db.kiraciIslemi({ firmaId: A.firmaId, kullaniciId: A.kullaniciId }, fn);

  /** Eylemdeki akış: kimliği doğrula, bağlantıyı dene, kaydet */
  async function kanalBagla(platform: string, ham: Record<string, string>, ad: string) {
    const kanal = kanallar.kanalHaritasi.get(platform)!;
    const kimlik = kanal.kimlikSemasi.parse(ham);
    const test = await kanal.baglantiTesti(kimlik, {});
    const g = woo.magazaAyarSemasi.parse({ ad, stokGonder: true, fiyatGonder: true, siparisAl: true, siparisBelgeTuru: "siparis" });
    return vtA(async (tx) => {
      await woo.magazaKaydet(tx, { firmaId: A.firmaId, kullaniciId: A.kullaniciId, platform, siteUrl: kanal.siteAdresi(kimlik), kimlik, ayarlar: test.ayarlar ?? {}, g }, null);
      return (await woo.magazaGetir(tx, platform))!;
    });
  }

  beforeAll(async () => {
    ham = await veritabaniniHazirla();
    db = await import("@/db");
    s = await import("@/db/schema");
    woo = await import("@/modules/eticaret/cekirdek");
    kanallar = await import("@/modules/eticaret/kanallar");
    wooKanal = kanallar.kanalHaritasi.get("woocommerce")!;
    stok = await import("@/modules/stok/servis");
    stokSema = await import("@/modules/stok/sema");
    const kayit = await import("@/modules/kayit/servis");
    const ortak = { telefon: "05321234567", sifre: "Sifre1234", kvkk: true as const, kosullar: true as const };
    A = await kayit.firmaKur({ ...ortak, firmaAdi: "A Mağaza", altAlanAdi: "a-magaza", adSoyad: "Ali Yılmaz", eposta: "ali@a.com" }, { ip: null });
    B = await kayit.firmaKur({ ...ortak, firmaAdi: "B Mağaza", altAlanAdi: "b-magaza", adSoyad: "Bora Kaya", eposta: "bora@b.com" }, { ip: null });
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL, init?: RequestInit) => sahteAg(String(url), init)));

    magaza = await kanalBagla("woocommerce", { siteUrl: "magaza.ornek.com", anahtar: "ck_" + "a".repeat(40), gizli: "cs_" + "b".repeat(40) }, "Web");
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await ham?.end();
  });

  it("anahtarlar şifreli saklanır ve başka firma mağazayı göremez", async () => {
    expect(magaza.kimlikSifreli).not.toContain("ck_");
    expect(magaza.siteUrl).toBe("https://magaza.ornek.com");
    expect(woo.kimlikCoz(magaza).anahtar).toBe("ck_" + "a".repeat(40));
    const bGorur = await db.kiraciIslemi({ firmaId: B.firmaId, kullaniciId: B.kullaniciId }, (tx) => tx.select().from(s.eticaretMagazalari));
    expect(bGorur).toHaveLength(0);
  });

  it("bağlantı testi ve yanlış anahtar", async () => {
    expect((await wooKanal.baglantiTesti(woo.kimlikCoz(magaza), {})).bilgi).toContain("TRY");
    await expect(wooKanal.baglantiTesti({ siteUrl: magaza.siteUrl, anahtar: "ck_yanlis", gizli: "cs_yanlis" }, {})).rejects.toThrow(/anahtar/i);
    expect(wooKanal.kimlikSemasi.safeParse({ siteUrl: "x.com", anahtar: "yanlis", gizli: "cs_" + "b".repeat(40) }).success).toBe(false);
  });

  it("ürünleri aktarır: basit + varyasyonlar, gruplu ürün atlanır; ikinci kez çalışınca yeni ürün açmaz", async () => {
    const r = await woo.urunleriIceAktar(vtA, magaza, wooKanal, true);
    expect(r).toMatchObject({ eklenen: 3, eslesen: 0, toplam: 3 });
    const urunler = await vtA((tx) => tx.select({ stokKodu: s.urunler.stokKodu, ad: s.urunler.ad, fiyat: s.urunler.satisFiyatiKurus }).from(s.urunler));
    expect(urunler.map((u) => u.stokKodu).sort()).toEqual(["KUPA-1", "TS-M", "TS-S"]);
    expect(urunler.find((u) => u.stokKodu === "TS-S")?.ad).toBe("Tişört - S");
    expect(urunler.find((u) => u.stokKodu === "KUPA-1")?.fiyat).toBe(12000);
    // açılış stoğu girildi
    const kupa = await vtA((tx) => tx.select().from(s.urunler).where(eq(s.urunler.stokKodu, "KUPA-1")));
    const bakiye = await vtA((tx) => stok.stokBakiyeleri(tx, kupa[0]!.id));
    expect(bakiye.reduce((a, b) => a + Number(b.miktar), 0)).toBe(7);
    const tekrar = await woo.urunleriIceAktar(vtA, magaza, wooKanal, true);
    expect(tekrar).toMatchObject({ eklenen: 0, eslesen: 3 });
  });

  it("stok ve fiyatı yalnız değişenler için mağazaya gönderir (basit ürünler ve varyasyonlar ayrı toplu istekte)", async () => {
    gonderilenler.length = 0;
    const r1 = await woo.stokGonder(vtA, magaza, wooKanal);
    expect(r1.gonderilen).toBe(3);
    const basit = gonderilenler.find((g) => g.yol === "products/batch")!.govde as { update: { id: number; stock_quantity: number; regular_price: string }[] };
    expect(basit.update[0]).toMatchObject({ id: 11, stock_quantity: 7, regular_price: "120.00" });
    expect(gonderilenler.some((g) => g.yol === "products/12/variations/batch")).toBe(true);
    // değişiklik yoksa hiçbir şey gönderilmez
    gonderilenler.length = 0;
    expect((await woo.stokGonder(vtA, magaza, wooKanal)).gonderilen).toBe(0);
    expect(gonderilenler).toHaveLength(0);
    // stok çıkışı → yalnız o ürün gider
    const [kupa] = await vtA((tx) => tx.select().from(s.urunler).where(eq(s.urunler.stokKodu, "KUPA-1")));
    const depo = await vtA((tx) => stok.varsayilanDepo(tx));
    await vtA(async (tx) => {
      const k = { firma: { id: A.firmaId, ad: "", altAlanAdi: "", durum: "aktif", logoUrl: null }, kullanici: { id: A.kullaniciId, ad: "", eposta: "", superAdmin: false }, paket };
      await stok.stokHareketiEkle(tx, k, stokSema.stokHareketSemasi.parse({ urunId: kupa!.id, depoId: depo, tip: "cikis", miktar: "2" }));
    });
    const r2 = await woo.stokGonder(vtA, magaza, wooKanal, [kupa!.id]);
    expect(r2.gonderilen).toBe(1);
    expect((gonderilenler[0]!.govde as { update: { stock_quantity: number }[] }).update[0]!.stock_quantity).toBe(5);
  });

  it("siparişleri alır: cari açar, KDV dahil fiyatla sipariş belgesi kesip onaylar; bekleyen ödeme alınmaz; tekrar alınmaz", async () => {
    SIPARISLER = [siparis(1, "processing"), siparis(2, "pending")];
    const r = await woo.siparisleriAl(vtA, magaza, wooKanal);
    expect(r).toEqual({ alinan: 1, hatali: 0 });
    const kayit = await vtA((tx) => tx.select().from(s.eticaretSiparisleri));
    expect(kayit).toHaveLength(1);
    expect(kayit[0]).toMatchObject({ uzakNo: "1001", durum: "aktarildi", toplamKurus: 29000 });
    const [belge] = await vtA((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, kayit[0]!.belgeId!)));
    expect(belge).toMatchObject({ tur: "siparis", yon: "satis", durum: "onaylandi", genelToplamKurus: 29000 });
    const [cari] = await vtA((tx) => tx.select().from(s.cariler).where(eq(s.cariler.id, kayit[0]!.cariId!)));
    expect(cari).toMatchObject({ unvan: "Ayşe Demir", eposta: "ayse@ornek.com" });
    // aynı sipariş ikinci kez gelirse yeni belge açılmaz
    const tekrar = await woo.siparisleriAl(vtA, magaza, wooKanal);
    expect(tekrar.alinan).toBe(0);
    expect(await vtA((tx) => tx.select().from(s.belgeler))).toHaveLength(1);
  });

  it("Woo vergi hesapladıysa KDV hariç fiyat ve %20 ile yazılır; aynı müşteri yeniden açılmaz", async () => {
    const belgeId = await vtA((tx) => woo.siparisIsle(tx, magaza, wooSiparisi(siparis(3, "completed", true) as never)));
    const satirlar = await vtA((tx) => tx.select().from(s.belgeSatirlari).where(eq(s.belgeSatirlari.belgeId, belgeId!)));
    expect(satirlar.map((x) => x.kdvOrani)).toEqual([20, 20]);
    const [belge] = await vtA((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, belgeId!)));
    expect(belge!.genelToplamKurus).toBe(26400);
    expect(await vtA((tx) => tx.select().from(s.cariler).where(eq(s.cariler.eposta, "ayse@ornek.com")))).toHaveLength(1);
  });

  it("Trendyol: barkodla mevcut ürüne eşleşir, değişen stok/fiyatı gönderir (liste ≥ satış), iptal paketi almaz", async () => {
    const ty = kanallar.kanalHaritasi.get("trendyol")!;
    await expect(kanalBagla("trendyol", { saticiId: "777", apiKey: "yanlis123", apiSecret: "tysecret1234" }, "TY")).rejects.toThrow(/kimlik/i);
    const m = await kanalBagla("trendyol", { saticiId: "777", apiKey: "tykey1234", apiSecret: "tysecret1234" }, "Trendyol mağazam");
    const r = await woo.urunleriIceAktar(vtA, m, ty, false);
    expect(r).toMatchObject({ eklenen: 1, eslesen: 1, toplam: 2 });
    const [termos] = await vtA((tx) => tx.select().from(s.urunler).where(eq(s.urunler.stokKodu, "TERMOS-1")));
    expect(termos).toMatchObject({ barkod: "8690000000028", satisFiyatiKurus: 40000 });

    gonderilenler.length = 0;
    expect((await woo.stokGonder(vtA, m, ty)).gonderilen).toBe(2);
    const govde = gonderilenler.find((g) => g.yol === "ty:inventory/sellers/777/products/price-and-inventory")!.govde as { items: { barcode: string; quantity: number; salePrice: number; listPrice: number }[] };
    const kupa = govde.items.find((i) => i.barcode === "8690000000011")!;
    expect(kupa).toMatchObject({ quantity: 5, salePrice: 120, listPrice: 150 });
    expect(govde.items.find((i) => i.barcode === "8690000000028")).toMatchObject({ quantity: 0, salePrice: 400, listPrice: 400 });

    const al = await woo.siparisleriAl(vtA, m, ty);
    expect(al).toEqual({ alinan: 1, hatali: 0 });
    const [kayit] = await vtA((tx) => tx.select().from(s.eticaretSiparisleri).where(eq(s.eticaretSiparisleri.magazaId, m.id)));
    expect(kayit).toMatchObject({ uzakId: "9001", uzakNo: "TY-1", durum: "aktarildi", toplamKurus: 27000 });
    const [belge] = await vtA((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, kayit!.belgeId!)));
    expect(belge).toMatchObject({ durum: "onaylandi", genelToplamKurus: 27000 });
    const satirlar = await vtA((tx) => tx.select().from(s.belgeSatirlari).where(eq(s.belgeSatirlari.belgeId, kayit!.belgeId!)));
    expect(satirlar[0]).toMatchObject({ kdvOrani: 20 });
    expect(satirlar[0]!.urunId).not.toBeNull();
  });

  it("Hepsiburada: satıcı stok koduyla eşleşir; aynı siparişin satırları tek belgede; eşleşmeyen satır taslak bırakır", async () => {
    const hb = kanallar.kanalHaritasi.get("hepsiburada")!;
    const m = await kanalBagla("hepsiburada", { merchantId: HB_MERCHANT, kullanici: "", sifre: "hbsifre123", userAgent: "swipeverse_dev" }, "HB");
    expect(await woo.urunleriIceAktar(vtA, m, hb, false)).toMatchObject({ eklenen: 0, eslesen: 1 });
    gonderilenler.length = 0;
    await woo.stokGonder(vtA, m, hb);
    expect(gonderilenler.find((g) => g.yol.endsWith("/stock-uploads"))!.govde).toEqual([{ hepsiburadaSku: "HBV0001", merchantSku: "TS-S", availableStock: 3 }]);
    expect(gonderilenler.find((g) => g.yol.endsWith("/price-uploads"))!.govde).toEqual([{ hepsiburadaSku: "HBV0001", merchantSku: "TS-S", price: 300 }]);
    expect(await woo.siparisleriAl(vtA, m, hb)).toEqual({ alinan: 1, hatali: 0 });
    const [kayit] = await vtA((tx) => tx.select().from(s.eticaretSiparisleri).where(eq(s.eticaretSiparisleri.magazaId, m.id)));
    expect(kayit).toMatchObject({ uzakNo: "HB-77", durum: "eslesmeyen_urun", toplamKurus: 40000 });
    const [belge] = await vtA((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, kayit!.belgeId!)));
    expect(belge).toMatchObject({ durum: "taslak", genelToplamKurus: 40000 });
  });

  it("N11: stok koduyla eşleşir; fiyat gönderiminde satış ve liste fiyatı birlikte gider", async () => {
    const n11 = kanallar.kanalHaritasi.get("n11")!;
    const m = await kanalBagla("n11", { appKey: "n11anahtar1", appSecret: "n11sifre1" }, "N11");
    expect(await woo.urunleriIceAktar(vtA, m, n11, false)).toMatchObject({ eklenen: 0, eslesen: 1 });
    gonderilenler.length = 0;
    await woo.stokGonder(vtA, m, n11);
    const g = gonderilenler.find((x) => x.yol === "n11:/ms/product/tasks/price-stock-update")!.govde as { payload: { integrator: string; skus: unknown[] } };
    expect(g.payload.skus).toEqual([{ stockCode: "TS-M", quantity: 4, salePrice: 300, listPrice: 350 }]);
    expect(await woo.siparisleriAl(vtA, m, n11)).toEqual({ alinan: 1, hatali: 0 });
    const [kayit] = await vtA((tx) => tx.select().from(s.eticaretSiparisleri).where(eq(s.eticaretSiparisleri.magazaId, m.id)));
    expect(kayit).toMatchObject({ uzakNo: "N11-9", durum: "aktarildi", toplamKurus: 29000 });
  });

  it("Shopify: Dev Dashboard uygulamasının Client ID/Secret'ı ile 24 saatlik belirteç alır", async () => {
    const kanal = kanallar.kanalHaritasi.get("shopify")!;
    expect(kanal.kimlikSemasi.safeParse({ magaza: "kahveci", clientId: "", clientSecret: "", token: "" }).success).toBe(false);
    const kimlik = kanal.kimlikSemasi.parse({ magaza: "kahveci", clientId: "a".repeat(32), clientSecret: "shpss_" + "s".repeat(32), token: "" });
    expect(kimlik.token).toBeUndefined();
    expect((await kanal.baglantiTesti(kimlik, {})).bilgi).toContain("Kahveci");
    expect(kimlik.erisim).toBe("shpat_cc_erisim");
    expect(Number(kimlik.bitis)).toBeGreaterThan(Date.now() + 23 * 3600_000);
    await expect(kanal.baglantiTesti({ magaza: "kahveci", clientId: "b".repeat(32), clientSecret: "yanlis-gizli-anahtar" }, {})).rejects.toThrow(/Client ID/);
  });

  it("Shopify: konumu bağlanırken kaydeder, stoku idempotent mutasyonla yazar, ödenmemiş siparişi almaz", async () => {
    const sh = kanallar.kanalHaritasi.get("shopify")!;
    const m = await kanalBagla("shopify", { magaza: "https://Kahveci.myshopify.com/", token: "shpat_" + "c".repeat(32) }, "Shopify");
    expect(m.ayarlar).toMatchObject({ konumId: "gid://shopify/Location/1" });
    expect(await woo.urunleriIceAktar(vtA, m, sh, false)).toMatchObject({ eklenen: 0, eslesen: 1 });
    shopifyIstekleri.length = 0;
    await woo.stokGonder(vtA, m, sh);
    const stok = shopifyIstekleri.find((x) => x.sorgu.includes("inventorySetQuantities"))!;
    expect(stok.sorgu).toContain("@idempotent(key: $anahtar)");
    expect(stok.degiskenler.input).toMatchObject({
      name: "available",
      quantities: [{ inventoryItemId: "gid://shopify/InventoryItem/1000", locationId: "gid://shopify/Location/1", quantity: 5, changeFromQuantity: null }],
    });
    const fiyat = shopifyIstekleri.find((x) => x.sorgu.includes("productVariantsBulkUpdate"))!;
    expect(fiyat.degiskenler).toEqual({ urunId: "gid://shopify/Product/10", varyantlar: [{ id: "gid://shopify/ProductVariant/100", price: "120.00" }] });
    expect(await woo.siparisleriAl(vtA, m, sh)).toEqual({ alinan: 1, hatali: 0 });
    const [kayit] = await vtA((tx) => tx.select().from(s.eticaretSiparisleri).where(eq(s.eticaretSiparisleri.magazaId, m.id)));
    expect(kayit).toMatchObject({ uzakNo: "1001", durum: "aktarildi", toplamKurus: 31000 });
    const [belge] = await vtA((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, kayit!.belgeId!)));
    // KDV dahil fiyattan birim net hesaplanırken kuruş yuvarlaması olabilir (ERP belge motoru birim fiyatı yuvarlar)
    expect(Math.abs(belge!.genelToplamKurus - 31000)).toBeLessThanOrEqual(1);
  });

  it("Trendyol hakedişi gerçek komisyonu ve ödeme tarihini işler; net kâr maliyet ve kesintiyi düşer", async () => {
    const ty = kanallar.kanalHaritasi.get("trendyol")!;
    const m = await vtA((tx) => woo.magazaGetir(tx, "trendyol"));
    expect(await woo.hakedisleriAl(vtA, m!, ty)).toEqual({ guncellenen: 1 });
    const [kayit] = await vtA((tx) => tx.select().from(s.eticaretSiparisleri).where(eq(s.eticaretSiparisleri.magazaId, m!.id)));
    expect(kayit).toMatchObject({ komisyonKurus: 4050, hakedisKurus: 22950, kesintiKaynagi: "gercek" });
    expect(kayit!.hakedisTarihi! > new Date().toISOString().slice(0, 10)).toBe(true);

    // Kupanın alış fiyatı 50 TL: Trendyol siparişi 2 kupa, KDV dahil 270 → net 225; maliyet 100; komisyon 40,50 → KDV hariç 33,75
    await vtA((tx) => tx.update(s.urunler).set({ alisFiyatiKurus: 5000 }).where(eq(s.urunler.stokKodu, "KUPA-1")));
    const analiz = await import("@/modules/analiz/servis");
    const bugun = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
    const r = await vtA((tx) => analiz.netKar(tx, { baslangic: bugun, bitis: bugun }));
    const tyKar = r.kanallar.find((x) => x.platform === "trendyol")!;
    expect(tyKar).toMatchObject({ siparis: 1, gelirKurus: 22500, maliyetKurus: 10000, komisyonKurus: 3375, netKurus: 9125, tahminiSiparis: 0 });
    expect(r.enKarli.find((u) => u.ad === "Kahve Kupası")).toBeTruthy();
  });

  it("kesinti ayarı değişince tahmini siparişler yeniden hesaplanır; nakit akışı hakedişleri tarihine yazar", async () => {
    const m = (await vtA((tx) => woo.magazaGetir(tx, "n11")))!;
    const ayarli = await vtA(async (tx) => {
      const [y] = await tx
        .update(s.eticaretMagazalari)
        .set({ ayarlar: { ...m.ayarlar, kesinti: { komisyonYuzde: 10, kargoKurus: 3000, hizmetKurus: 0, hakedisGun: 7 } } })
        .where(eq(s.eticaretMagazalari.id, m.id))
        .returning();
      return woo.tahminleriYenile(tx, y!);
    });
    expect(ayarli).toBe(1);
    const [kayit] = await vtA((tx) => tx.select().from(s.eticaretSiparisleri).where(eq(s.eticaretSiparisleri.magazaId, m.id)));
    expect(kayit).toMatchObject({ komisyonKurus: 2900, kargoKurus: 3000, hakedisKurus: 29000 - 2900 - 3000, kesintiKaynagi: "tahmini" });

    const analiz = await import("@/modules/analiz/servis");
    const n = await vtA((tx) => analiz.nakitAkisi(tx, 30));
    const hk = n.kalemler.filter((x) => x.tur === "hakedis");
    expect(hk.find((x) => x.aciklama.startsWith("Trendyol"))?.tutar).toBe(22950);
    expect(hk.find((x) => x.aciklama.startsWith("N11"))?.tutar).toBe(23100);
    expect(n.gunler).toHaveLength(31);
    expect(n.kapanisKurus).toBe(n.acilisKurus + n.kalemler.reduce((t, x) => t + x.tutar, 0));
  });

  it("stok tahmini satış hızından tükenme gününü hesaplar ve tedarikçiye taslak alış siparişi açar", async () => {
    const analiz = await import("@/modules/analiz/servis");
    const { arkaPlanKiracisi } = await import("@/modules/kiraci/arka-plan");
    const { cariKaydet } = await import("@/modules/cari/servis");
    const { cariSemasi } = await import("@/modules/cari/sema");
    const [kupa] = await vtA((tx) => tx.select().from(s.urunler).where(eq(s.urunler.stokKodu, "KUPA-1")));
    const depoId = await vtA((tx) => stok.varsayilanDepo(tx));
    // Son 30 günde 30 adet satış → günde 1
    await vtA((tx) => tx.insert(s.stokHareketleri).values({ firmaId: A.firmaId, urunId: kupa!.id, depoId, tip: "satis", miktar: "-30", tarih: new Date(Date.now() - 5 * 86_400_000) }));
    await vtA((tx) => tx.insert(s.stokHareketleri).values({ firmaId: A.firmaId, urunId: kupa!.id, depoId, tip: "giris", miktar: "33" }));
    const liste = await vtA((tx) => analiz.stokTahmini(tx, { gun: 30, hedefGun: 30 }));
    const t = liste.find((x) => x.urunId === kupa!.id)!;
    const stokNow = t.stok;
    expect(t.gunlukHiz).toBe(1);
    expect(t.kalanGun).toBe(Math.floor(stokNow));
    expect(t.oneri).toBe(Math.max(0, Math.ceil(30 - stokNow)));

    const idler = await vtA(async (tx) => {
      const k = await arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId);
      const tedarikci = await cariKaydet(tx, k, cariSemasi.parse({ tip: "tedarikci", unvan: "Seramik Ltd." }));
      return analiz.satinAlmaTaslaklari(tx, k, [{ urunId: kupa!.id, tedarikciId: tedarikci, miktar: 25 }]);
    });
    expect(idler).toHaveLength(1);
    const [belge] = await vtA((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, idler[0]!)));
    expect(belge).toMatchObject({ tur: "siparis", yon: "alis", durum: "taslak", araToplamKurus: 125000 });
  });

  it("sipariş hazırlama: toplama listesi birleştirir, paketlenince faturalar, kargo firması olmadan kargoya verilmez", async () => {
    const hz = await import("@/modules/hazirlik/servis");
    const { arkaPlanKiracisi } = await import("@/modules/kiraci/arka-plan");
    const liste = await vtA((tx) => hz.hazirlikListesi(tx));
    const ty = liste.find((x) => x.no === "TY-1")!;
    expect(ty).toMatchObject({ hazirlik: "bekliyor", belgeTuru: "siparis" });
    expect(ty.satirlar[0]).toMatchObject({ stokKodu: "KUPA-1", barkod: "8690000000011", miktar: 2 });
    expect(liste.some((x) => x.no === "HB-77")).toBe(false); // eşleşmeyen ürünlü sipariş hazırlanmaz
    const toplama = hz.toplamaListesi(liste);
    expect(toplama.find((x) => x.stokKodu === "KUPA-1")!.miktar).toBeGreaterThanOrEqual(2);

    const stokOnce = Number((await vtA((tx) => stok.stokBakiyeleri(tx, ty.satirlar[0]!.urunId!))).reduce((t, b) => t + Number(b.miktar), 0));
    const r = await vtA(async (tx) => hz.durumDegistir(tx, await arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId), [ty.id], "paketlendi", { faturala: true }));
    expect(r.faturalanan).toBe(1);
    const [es] = await vtA((tx) => tx.select().from(s.eticaretSiparisleri).where(eq(s.eticaretSiparisleri.id, ty.id)));
    const [fatura] = await vtA((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, es!.belgeId!)));
    expect(fatura).toMatchObject({ tur: "fatura", durum: "onaylandi" });
    expect(es!.paketlenmeAt).not.toBeNull();
    const stokSonra = Number((await vtA((tx) => stok.stokBakiyeleri(tx, ty.satirlar[0]!.urunId!))).reduce((t, b) => t + Number(b.miktar), 0));
    expect(stokSonra).toBe(stokOnce - 2);

    await expect(vtA(async (tx) => hz.durumDegistir(tx, await arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId), [ty.id], "kargolandi"))).rejects.toThrow(/Kargo firmasını/);
    await vtA(async (tx) => hz.durumDegistir(tx, await arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId), [ty.id], "kargolandi", { kargoFirmasi: "Trendyol Express", takipNo: "TEX123" }));
    expect((await vtA((tx) => hz.hazirlikListesi(tx))).some((x) => x.id === ty.id)).toBe(false);
    expect((await vtA((tx) => hz.hazirlikListesi(tx, { kargolananlar: true }))).find((x) => x.id === ty.id)).toMatchObject({ takipNo: "TEX123" });
  });

  it("dış adres koruması yerel ağı reddeder", async () => {
    const { ozelAgMi } = await import("@/lib/dis-adres");
    for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.1.1", "172.20.0.5", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1", "100.64.0.1"]) expect(ozelAgMi(ip), ip).toBe(true);
    for (const ip of ["93.184.216.34", "1.1.1.1", "2606:4700::1111"]) expect(ozelAgMi(ip), ip).toBe(false);
    const { disAdresDogrula } = await import("@/lib/dis-adres");
    await expect(disAdresDogrula("http://localhost")).rejects.toThrow(/Yerel/);
    await expect(disAdresDogrula("http://ornek.com:22")).rejects.toThrow(/port/);
    await expect(disAdresDogrula("https://user:pass@ornek.com")).rejects.toThrow(/şifre/);
    await expect(disAdresDogrula("http://ornek.com", { yalnizHttps: true })).rejects.toThrow(/https/);
  });

  it("site izleme: kontrol kaydı, durum değişimi ve başka firmanın görememesi", async () => {
    const si = await import("@/modules/site-izleme/servis");
    const id = await vtA((tx) => si.siteEkle(tx, A.firmaId, { ad: "Site", url: "https://ornek.com", arananMetin: null }));
    const ilk = await vtA((tx) => si.kontrolKaydet(tx, A.firmaId, id, "bilinmiyor", { basarili: true, kod: 200, sureMs: 120, hata: null, sslBitis: null }));
    expect(ilk.degisti).toBe(false); // bilinmiyor → ayakta bildirim gerektirmez
    const coktu = await vtA((tx) => si.kontrolKaydet(tx, A.firmaId, id, "ayakta", { basarili: false, kod: 503, sureMs: 50, hata: "HTTP 503", sslBitis: null }));
    expect(coktu).toEqual({ degisti: true, yeniDurum: "cokmus" });
    const liste = await vtA((tx) => si.siteListesi(tx));
    expect(liste[0]).toMatchObject({ sonDurum: "cokmus", sonHata: "HTTP 503" });
    expect(liste[0]!.erisim24).toBe(50);
    const bGorur = await db.kiraciIslemi({ firmaId: B.firmaId, kullaniciId: B.kullaniciId }, (tx) => tx.select().from(s.siteKontrolleri));
    expect(bGorur).toHaveLength(0);
  });
});
