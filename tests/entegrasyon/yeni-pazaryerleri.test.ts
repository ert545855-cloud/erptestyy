/**
 * Çiçeksepeti, Pazarama ve Amazon Türkiye kanalları — sahte API'lerle: kimlik doğrulama, ürün sayfaları,
 * stok/fiyat gövdeleri ve siparişlerin ortak biçime çevrilmesi.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Kanal, OrtakSiparis, StokDegisimi, UrunAdayi } from "@/modules/eticaret/kanal";
import { ciceksepetiKanali, csTarih } from "@/modules/eticaret/kanallar/ciceksepeti";
import { pazaramaKanali } from "@/modules/eticaret/kanallar/pazarama";
import { amazonKanali, AMAZON_TR } from "@/modules/eticaret/kanallar/amazon";
import { kanalHaritasi } from "@/modules/eticaret/kanallar";

type Istek = { url: URL; yontem: string; basliklar: Record<string, string>; govde: unknown };
let istekler: Istek[] = [];
let yanitla: (i: Istek) => Response;

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  istekler = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (u: string | URL, init?: RequestInit) => {
      const ham = init?.body ? String(init.body) : undefined;
      let govde: unknown = ham;
      try {
        govde = ham ? JSON.parse(ham) : undefined;
      } catch {
        /* form gövdesi */
      }
      const i: Istek = { url: new URL(String(u)), yontem: init?.method ?? "GET", basliklar: (init?.headers ?? {}) as Record<string, string>, govde };
      istekler.push(i);
      return yanitla(i);
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

async function hepsi<T>(g: AsyncGenerator<T[]>): Promise<T[]> {
  const s: T[] = [];
  for await (const p of g) s.push(...p);
  return s;
}

const degisim = (u: UrunAdayi, ek: Partial<StokDegisimi>): StokDegisimi => ({ uzakUrunId: u.uzakUrunId, uzakVaryasyonId: u.uzakVaryasyonId, sku: u.sku, uzakEk: u.uzakEk ?? null, ...ek });

it("üç yeni kanal kayıtlı", () => {
  for (const p of ["ciceksepeti", "pazarama", "amazon"]) expect((kanalHaritasi.get(p) as Kanal).platform).toBe(p);
});

/* --------------------------------- Çiçeksepeti --------------------------------- */
describe("Çiçeksepeti", () => {
  const k = ciceksepetiKanali.kimlikSemasi.parse({ saticiId: "123456", apiKey: "cs-anahtar-0123456789" });

  beforeEach(() => {
    yanitla = (i) => {
      if (i.basliklar["x-api-key"] !== "cs-anahtar-0123456789" || i.basliklar["User-Agent"] !== "123456") return json({ Message: "Yetkisiz" }, 401);
      if (i.url.pathname === "/api/v1/Products")
        return json({
          totalCount: 2,
          products: [
            { productName: "Gül Buketi", productCode: "KC100", stockCode: "GUL-1", barcode: "869000000001", StockQuantity: 5, SalesPrice: 450, ListPrice: 500, images: ["https://img/1.jpg"] },
            { productName: "Orkide", productCode: "KC101", stockCode: "ORK-1", stockQuantity: 0, salesPrice: 900, listPrice: 900 },
          ],
        });
      if (i.url.pathname === "/api/v1/Products/price-and-stock") return json({ batchId: "b-1" });
      if (i.url.pathname === "/api/v1/Order/GetOrders") {
        const g = i.govde as { page: number };
        const ortak = { orderId: 777, orderCreateDate: "30.11.2026", orderCreateTime: "14:05", senderName: "Elif Kaya", senderPhone: "05321112233", senderAddress: "Bağdat Cd. 10", senderCity: "İstanbul", senderDistrict: "Kadıköy", senderTaxNumber: "11111111111", receiverName: "Zeynep Kaya", receiverAddress: "Atatürk Cd. 5", receiverCity: "Ankara", receiverDistrict: "Çankaya", receiverPhone: "05339998877", isOrderStatusActive: true, cardMessage: "İyi ki doğdun" };
        if (g.page > 0) return json({ pageCount: 1, supplierOrderListWithBranch: [] });
        return json({
          pageCount: 1,
          orderListCount: 3,
          supplierOrderListWithBranch: [
            { ...ortak, orderItemId: 1, orderItemStatusId: 1, orderProductStatus: "Yeni", code: "GUL-1", productId: 9, name: "Gül Buketi", quantity: 1, totalPrice: 450 },
            { ...ortak, orderItemId: 2, orderItemStatusId: 1, code: "ORK-1", name: "Orkide", quantity: 2, totalPrice: 1700 },
            { ...ortak, orderItemId: 3, orderItemStatusId: 18, code: "ORK-1", name: "Orkide", quantity: 1, totalPrice: 900 },
            { ...ortak, orderId: 778, orderItemId: 4, orderItemStatusId: 1, code: "GUL-1", quantity: 1, totalPrice: 450, isOrderStatusActive: false },
          ],
        });
      }
      return json({}, 404);
    };
  });

  it("kimlik ve bağlantı testi: satıcı ID User-Agent'ta gider", async () => {
    expect(ciceksepetiKanali.kimlikSemasi.safeParse({ saticiId: "abc", apiKey: "x".repeat(20) }).success).toBe(false);
    expect((await ciceksepetiKanali.baglantiTesti(k, {})).bilgi).toBe("2 ürün");
    await expect(ciceksepetiKanali.baglantiTesti({ ...k, apiKey: "yanlis-anahtar-000" }, {})).rejects.toThrow(/kimlik/);
  });

  it("ürünler stok koduyla gelir; büyük/küçük harfli alan adları okunur", async () => {
    const u = await hepsi(ciceksepetiKanali.urunSayfalari(k, {}));
    expect(u).toHaveLength(2);
    expect(u[0]).toMatchObject({ sku: "GUL-1", barkod: "869000000001", fiyatKurus: 45000, stok: 5, gorsel: "https://img/1.jpg" });
    expect(u[1]).toMatchObject({ sku: "ORK-1", fiyatKurus: 90000, stok: 0 });
  });

  it("stok ve fiyat ayrı isteklerle gider; liste fiyatı satıştan büyük değilse gönderilmez", async () => {
    const u = await hepsi(ciceksepetiKanali.urunSayfalari(k, {}));
    istekler = [];
    await ciceksepetiKanali.stokFiyatGonder(k, {}, [degisim(u[0]!, { stok: 3, fiyatKurus: 42000 }), degisim(u[1]!, { fiyatKurus: 95000 })]);
    const g = istekler.map((i) => i.govde as { items: unknown[] });
    expect(istekler.every((i) => i.yontem === "PUT")).toBe(true);
    expect(g[0]!.items).toEqual([{ stockCode: "GUL-1", stockQuantity: 3 }]);
    expect(g[1]!.items).toEqual([
      { stockCode: "GUL-1", salesPrice: 420, listPrice: 500 },
      { stockCode: "ORK-1", salesPrice: 950 },
    ]);
  }, 10_000);

  it("alt sipariş satırları tek siparişte birleşir; iade ve pasif satırlar alınmaz; fatura gönderene kesilir", async () => {
    const s = await hepsi(ciceksepetiKanali.siparisSayfalari(k, {}, new Date(Date.now() - 2 * 86_400_000)));
    const a = s.find((x) => x.uzakId === "777")!;
    expect(a).toMatchObject({ alinir: true, toplamTl: 2150, vergiDahil: true, not: "Kart notu: İyi ki doğdun" });
    expect(a.satirlar.map((x) => [x.sku, x.miktar, x.toplamTl])).toEqual([["GUL-1", 1, 450], ["ORK-1", 2, 1700]]);
    expect(a.musteri).toMatchObject({ ad: "Elif Kaya", il: "İstanbul", ilce: "Kadıköy", vergiNo: "11111111111" });
    expect(a.teslimat).toMatchObject({ ad: "Zeynep Kaya", il: "Ankara", ilce: "Çankaya" });
    expect(a.tarih.toISOString()).toBe("2026-11-30T11:05:00.000Z");
    expect(s.find((x) => x.uzakId === "778")!.alinir).toBe(false);
    // Tarih aralığı Türkiye saatiyle ve 14 günü aşmadan
    const g = istekler.find((i) => i.url.pathname.endsWith("GetOrders"))!.govde as { startDate: string; endDate: string };
    expect(g.startDate).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
  });

  it("tarih biçimleri", () => {
    expect(csTarih("2026-11-30T09:00:00")!.toISOString()).toBe("2026-11-30T06:00:00.000Z");
    expect(csTarih("2026-11-30T09:00:00Z")!.toISOString()).toBe("2026-11-30T09:00:00.000Z");
    expect(csTarih("1.12.2026 08:30")!.toISOString()).toBe("2026-12-01T05:30:00.000Z");
    expect(csTarih(null)).toBeNull();
  });
});

/* ----------------------------------- Pazarama ----------------------------------- */
describe("Pazarama", () => {
  let belirtecSayisi = 0;
  beforeEach(() => {
    belirtecSayisi = 0;
    yanitla = (i) => {
      if (i.url.hostname === "isortagimgiris.pazarama.com") {
        if (i.basliklar.Authorization !== `Basic ${Buffer.from("pz-anahtar-1:pz-gizli-anahtar-1").toString("base64")}`) return json({ error: "invalid_client" }, 400);
        expect(String(i.govde)).toContain("scope=merchantgatewayapi.fullaccess");
        belirtecSayisi++;
        return json({ data: { accessToken: "pz-belirtec", expiresIn: 3600 }, success: true });
      }
      if (i.basliklar.Authorization !== "Bearer pz-belirtec") return json({}, 401);
      if (i.url.pathname === "/product/getProducts")
        return json({
          success: true,
          data:
            i.url.searchParams.get("Page") === "1"
              ? [{ name: "Termos", displayName: "Çelik Termos 500 ml", code: "8690000000123", stockCode: "TRM-1", stockCount: 12, listPrice: 400, salePrice: 350, vatRate: 20, images: [{ imageUrl: "https://img/t.jpg" }] }]
              : [],
        });
      if (i.url.pathname === "/product/updateStock" || i.url.pathname === "/product/updatePrice") return json({ success: true, data: "veri-1" });
      if (i.url.pathname === "/order/getOrdersForApi")
        return json({
          success: true,
          data: [
            {
              orderId: "a1b2",
              orderNumber: 735071747,
              orderDate: "2026-11-30T10:00:00",
              orderAmount: { value: 700, valueString: "700,00" },
              orderStatus: 3,
              customerName: "Murat Ak",
              customerEmail: "murat@ornek.com",
              shipmentAddress: { nameSurname: "Murat Ak", address: "Cumhuriyet Mh. 3", cityName: "Bursa", districtName: "Nilüfer", phoneNumber: "05001112233" },
              billingAddress: { nameSurname: "Ak Ltd.", companyName: "Ak Ltd.", address: "Sanayi Cd. 9", cityName: "Bursa", districtName: "Osmangazi", taxNumber: "1234567890", taxOffice: "Uludağ" },
              items: [
                { orderItemId: "x1", orderItemStatus: 3, quantity: 2, totalPrice: { value: 700 }, product: { name: "Çelik Termos", code: "8690000000123", stockCode: "TRM-1", vatRate: 20 } },
                { orderItemId: "x2", orderItemStatus: 6, quantity: 1, totalPrice: { value: 350 }, product: { name: "Çelik Termos", code: "8690000000123" } },
              ],
            },
            { orderId: "c3d4", orderNumber: 735071748, orderDate: "2026-11-30T11:00:00", orderStatus: 6, items: [{ orderItemStatus: 6, quantity: 1, totalPrice: 350, product: { code: "8690000000123" } }] },
          ],
        });
      return json({}, 404);
    };
  });

  const kimlik = () => pazaramaKanali.kimlikSemasi.parse({ apiKey: "pz-anahtar-1", apiSecret: "pz-gizli-anahtar-1" });

  it("client_credentials belirteci kimliğe yazılır ve yeniden kullanılır; yanlış anahtar anlaşılır hata verir", async () => {
    const k = kimlik();
    await pazaramaKanali.baglantiTesti(k, {});
    await hepsi(pazaramaKanali.urunSayfalari(k, {}));
    expect(k.erisim).toBe("pz-belirtec");
    expect(belirtecSayisi).toBe(1);
    await expect(pazaramaKanali.baglantiTesti({ apiKey: "pz-anahtar-1", apiSecret: "yanlis-gizli-xx" }, {})).rejects.toThrow(/API Key ya da Secret/);
    // Kayıtlı kimlik güncellenirken anahtar aynıysa belirteç korunur
    expect(pazaramaKanali.kimlikBirlestir!(kimlik(), k).erisim).toBe("pz-belirtec");
  });

  it("ürünler barkod (ürün kodu) ve stok koduyla gelir; stok ve fiyat ayrı uçlara yazılır", async () => {
    const k = kimlik();
    const u = await hepsi(pazaramaKanali.urunSayfalari(k, {}));
    expect(u).toEqual([expect.objectContaining({ uzakUrunId: "8690000000123", sku: "TRM-1", barkod: "8690000000123", fiyatKurus: 35000, stok: 12, kdvOrani: 20, ad: "Çelik Termos 500 ml" })]);
    istekler = [];
    await pazaramaKanali.stokFiyatGonder(k, {}, [degisim(u[0]!, { stok: 9, fiyatKurus: 32000 })]);
    expect(istekler.map((i) => [i.url.pathname, i.govde])).toEqual([
      ["/product/updateStock", { items: [{ code: "8690000000123", stockCount: 9 }] }],
      ["/product/updatePrice", { items: [{ code: "8690000000123", salePrice: 320, listPrice: 400 }] }],
    ]);
  });

  it("siparişler: tutar nesneleri, iptal kalemleri ayıklanır, fatura adresi müşteriye yazılır", async () => {
    const s: OrtakSiparis[] = await hepsi(pazaramaKanali.siparisSayfalari(kimlik(), {}, new Date(Date.now() - 86_400_000)));
    const a = s.find((x) => x.uzakId === "a1b2")!;
    expect(a).toMatchObject({ no: "735071747", alinir: true, toplamTl: 700 });
    expect(a.satirlar).toEqual([expect.objectContaining({ sku: "TRM-1", barkod: "8690000000123", miktar: 2, toplamTl: 700, kdvOrani: 20 })]);
    expect(a.musteri).toMatchObject({ ad: "Ak Ltd.", firma: "Ak Ltd.", vergiNo: "1234567890", vergiDairesi: "Uludağ", il: "Bursa", ilce: "Osmangazi" });
    expect(a.teslimat).toMatchObject({ ad: "Murat Ak", ilce: "Nilüfer" });
    expect(a.tarih.toISOString()).toBe("2026-11-30T07:00:00.000Z");
    expect(s.find((x) => x.uzakId === "c3d4")!.alinir).toBe(false);
  });
});

/* ------------------------------------ Amazon ------------------------------------ */
describe("Amazon Türkiye", () => {
  const ham = { saticiId: "A1B2C3D4E5F6G7", clientId: "amzn1.application-oa2-client.abc123", clientSecret: "amzn1.oa2-cs.v1." + "s".repeat(40), yenileme: "Atzr|" + "r".repeat(60) };
  let patchYaniti: unknown = { status: "ACCEPTED", submissionId: "1", sku: "x" };

  beforeEach(() => {
    patchYaniti = { status: "ACCEPTED", submissionId: "1", sku: "x" };
    yanitla = (i) => {
      if (i.url.hostname === "api.amazon.com") {
        const f = new URLSearchParams(String(i.govde));
        if (f.get("client_secret") !== ham.clientSecret) return json({ error: "invalid_client" }, 401);
        if (f.get("refresh_token") !== ham.yenileme) return json({ error: "invalid_grant" }, 400);
        return json({ access_token: "Atza|erisim", expires_in: 3600 });
      }
      if (i.basliklar["x-amz-access-token"] !== "Atza|erisim") return json({ errors: [{ message: "Unauthorized" }] }, 403);
      if (i.url.pathname === "/sellers/v1/marketplaceParticipations")
        return json({ payload: [{ marketplace: { id: AMAZON_TR }, participation: { isParticipating: true }, storeName: "Kahve Dünyam" }] });
      if (i.url.pathname === `/listings/2021-08-01/items/${ham.saticiId}`) {
        expect(i.url.searchParams.get("marketplaceIds")).toBe(AMAZON_TR);
        const ikinci = i.url.searchParams.get("pageToken") === "s2";
        return json({
          numberOfResults: 2,
          items: [
            ikinci
              ? { sku: "KUPA-1", summaries: [{ marketplaceId: AMAZON_TR, asin: "B0KUPA", productType: "DRINKING_CUP", itemName: "Kupa" }], offers: [{ marketplaceId: AMAZON_TR, offerType: "B2C", price: { amount: "120.00", currencyCode: "TRY" } }], fulfillmentAvailability: [{ fulfillmentChannelCode: "DEFAULT", quantity: 7 }] }
              : { sku: "TS-M", summaries: [{ marketplaceId: AMAZON_TR, asin: "B0TS", productType: "SHIRT", itemName: "Tişört M", mainImage: { link: "https://m.media/ts.jpg" } }], offers: [{ marketplaceId: AMAZON_TR, offerType: "B2C", price: { amount: "299.90", currencyCode: "TRY" } }], fulfillmentAvailability: [{ fulfillmentChannelCode: "AMAZON_EU", quantity: 40 }] },
          ],
          pagination: ikinci ? {} : { nextToken: "s2" },
        });
      }
      if (i.yontem === "PATCH") return json(patchYaniti);
      if (i.url.pathname === "/orders/2026-01-01/orders")
        return json({
          orders: [
            {
              orderId: "405-1234567-1234567",
              createdTime: "2026-11-30T08:00:00Z",
              lastUpdatedTime: "2026-11-30T09:00:00Z",
              salesChannel: { channelName: "AMAZON", marketplaceId: AMAZON_TR },
              buyer: { buyerName: "Can Er", buyerEmail: "x@marketplace.amazon.com.tr" },
              recipient: { deliveryAddress: { name: "Can Er", addressLine1: "Kızılay Mh. 4", city: "Çankaya", stateOrRegion: "Ankara", postalCode: "06420", phone: "+905001112233" } },
              proceeds: { grandTotal: { amount: "389.80", currencyCode: "TRY" } },
              fulfillment: { fulfillmentStatus: "UNSHIPPED", fulfilledBy: "MERCHANT" },
              orderItems: [
                {
                  orderItemId: "1",
                  quantityOrdered: 1,
                  product: { asin: "B0TS", title: "Tişört M", sellerSku: "TS-M", price: { unitPrice: { amount: "299.90", currencyCode: "TRY" } } },
                  proceeds: { proceedsTotal: { amount: "389.80", currencyCode: "TRY" }, breakdowns: [{ type: "ITEM", subtotal: { amount: "299.90", currencyCode: "TRY" } }, { type: "SHIPPING", subtotal: { amount: "89.90", currencyCode: "TRY" } }] },
                },
              ],
            },
            { orderId: "405-0000000-0000000", createdTime: "2026-11-30T08:00:00Z", lastUpdatedTime: "2026-11-30T08:00:00Z", salesChannel: { channelName: "AMAZON" }, fulfillment: { fulfillmentStatus: "PENDING" }, orderItems: [{ orderItemId: "9", quantityOrdered: 1, product: { sellerSku: "TS-M" } }] },
          ],
        });
      return json({}, 404);
    };
  });

  it("kimlik biçimi denetlenir; LWA belirteci alınır, Türkiye pazar yeri doğrulanır", async () => {
    expect(amazonKanali.kimlikSemasi.safeParse({ ...ham, yenileme: "yanlis" }).success).toBe(false);
    const k = amazonKanali.kimlikSemasi.parse(ham);
    expect((await amazonKanali.baglantiTesti(k, {})).bilgi).toContain("Kahve Dünyam");
    expect(k.erisim).toBe("Atza|erisim");
    await expect(amazonKanali.baglantiTesti({ ...ham, yenileme: "Atzr|iptal" }, {})).rejects.toThrow(/yenileme belirteci/);
  });

  it("listelemeler sayfa jetonuyla gelir; yalnız satıcı stoğu (DEFAULT) okunur", async () => {
    const u = await hepsi(amazonKanali.urunSayfalari(amazonKanali.kimlikSemasi.parse(ham), {}));
    expect(u.map((x) => [x.sku, x.fiyatKurus, x.stok])).toEqual([["TS-M", 29990, null], ["KUPA-1", 12000, 7]]);
    expect(JSON.parse(u[1]!.uzakEk!)).toEqual({ asin: "B0KUPA", tur: "DRINKING_CUP" });
  });

  it("stok ve fiyat SKU başına PATCH ile, ürün türü ve KDV dahil fiyatla yazılır; reddedilen SKU hata verir", async () => {
    const k = amazonKanali.kimlikSemasi.parse(ham);
    const u = await hepsi(amazonKanali.urunSayfalari(k, {}));
    istekler = [];
    await amazonKanali.stokFiyatGonder(k, {}, [degisim(u[1]!, { stok: 5, fiyatKurus: 11990 })]);
    const p = istekler.find((i) => i.yontem === "PATCH")!;
    expect(p.url.pathname).toBe(`/listings/2021-08-01/items/${ham.saticiId}/KUPA-1`);
    expect(p.govde).toEqual({
      productType: "DRINKING_CUP",
      patches: [
        { op: "replace", path: "/attributes/fulfillment_availability", value: [{ fulfillment_channel_code: "DEFAULT", quantity: 5 }] },
        { op: "replace", path: "/attributes/purchasable_offer", value: [{ marketplace_id: AMAZON_TR, currency: "TRY", our_price: [{ schedule: [{ value_with_tax: 119.9 }] }] }] },
      ],
    });
    patchYaniti = { status: "INVALID", sku: "KUPA-1", submissionId: "2", issues: [{ severity: "ERROR", message: "Fiyat çok düşük" }] };
    await expect(amazonKanali.stokFiyatGonder(k, {}, [degisim(u[1]!, { fiyatKurus: 100 })])).rejects.toThrow(/KUPA-1: Fiyat çok düşük/);
  });

  it("siparişler v2026-01-01 ile; kargo ayrı satır, ödemesi onaylanmamış sipariş alınmaz", async () => {
    const s = await hepsi(amazonKanali.siparisSayfalari(amazonKanali.kimlikSemasi.parse(ham), {}, new Date()));
    const q = istekler.find((i) => i.url.pathname === "/orders/2026-01-01/orders")!.url.searchParams;
    expect(q.get("fulfilledBy")).toBe("MERCHANT");
    expect(new Date(q.get("lastUpdatedAfter")!).getTime()).toBeLessThan(Date.now() - 2 * 60_000);
    const a = s[0]!;
    expect(a).toMatchObject({ no: "405-1234567-1234567", alinir: true, toplamTl: 389.8, vergiDahil: true });
    expect(a.satirlar).toEqual([expect.objectContaining({ sku: "TS-M", miktar: 1, toplamTl: 299.9 })]);
    expect(a.ekSatirlar).toEqual([{ ad: "Kargo", toplamTl: 89.9 }]);
    expect(a.musteri).toMatchObject({ ad: "Can Er", il: "Ankara", ilce: "Çankaya" });
    expect(s[1]!.alinir).toBe(false);
  });
});
