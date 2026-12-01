/**
 * Pazaryerinde ürün oluşturma: kategori arama, özellik/değer, marka, gönderim, onay takibi (Trendyol, Hepsiburada,
 * N11) ve yapay zekâ içerik önerisi — sahte API'lerle.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type postgres from "postgres";
import { testDbVar, veritabaniniHazirla } from "../yardimci/veritabani";

process.env.ANTHROPIC_API_KEY = "sk-test";
process.env.ANTHROPIC_BASE_URL = "https://claude.test";

const d = testDbVar ? describe : describe.skip;
const json = (v: unknown, durum = 200) => new Response(JSON.stringify(v), { status: durum, headers: { "content-type": "application/json" } });
const istekler: { url: string; yontem: string; govde: string; basliklar: Record<string, string>; dosya?: string }[] = [];
let tyBatch = "IN_PROGRESS";

async function sahte(url: string, init?: RequestInit): Promise<Response> {
  const u = new URL(url);
  const yontem = init?.method ?? "GET";
  let govde = "";
  let dosya: string | undefined;
  if (init?.body instanceof FormData) dosya = await (init.body.get("file") as Blob).text();
  else govde = String(init?.body ?? "");
  istekler.push({ url, yontem, govde, basliklar: (init?.headers ?? {}) as Record<string, string>, dosya });

  if (u.hostname === "apigw.trendyol.com") {
    const p = u.pathname.replace("/integration/", "");
    if (p === "product/product-categories")
      return json({ categories: [{ id: 1, name: "Kadın", subCategories: [{ id: 10, name: "Giyim", subCategories: [{ id: 101, name: "Elbise", subCategories: [] }, { id: 102, name: "Gömlek", subCategories: [] }] }] }, { id: 2, name: "Elektronik", subCategories: [{ id: 201, name: "Kulaklık", subCategories: [] }] }] });
    if (p === "product/categories/101/attributes")
      return json({
        id: 101,
        categoryAttributes: [
          { attribute: { id: 47, name: "Renk" }, required: true, allowCustom: true, varianter: false },
          { attribute: { id: 338, name: "Beden" }, required: true, allowCustom: false, varianter: true },
          { attribute: { id: 14, name: "Materyal" }, required: false, allowCustom: false },
        ],
      });
    if (p === "product/categories/101/attributes/338/values") return json({ totalPages: 1, content: [{ attributeValueId: 4872, attributeValueName: "M" }, { attributeValueId: 4873, attributeValueName: "L" }] });
    if (p === "product/categories/101/attributes/14/values") return json({ totalPages: 1, content: [{ attributeValueId: 82, attributeValueName: "Keten" }, { attributeValueId: 83, attributeValueName: "Pamuk" }] });
    if (p === "product/brands/by-name") return json([{ id: 555, name: "Örnek Moda" }]);
    if (p === "product/sellers/777/v2/products" && yontem === "POST") return json({ batchRequestId: "batch-1" });
    if (p === "product/sellers/777/products/batch-requests/batch-1")
      return json({ status: tyBatch === "IN_PROGRESS" ? "IN_PROGRESS" : "COMPLETED", items: [{ status: tyBatch === "IN_PROGRESS" ? "PENDING" : "SUCCESS", failureReasons: [], requestItem: { barcode: "8690000000001" } }] });
    if (p.startsWith("product/sellers/777/products")) return json({ totalPages: 1, page: 0, content: [] });
  }
  if (u.hostname === "mpop.hepsiburada.com") {
    if (u.pathname === "/product/api/categories/get-all-categories") return json({ data: [{ categoryId: 6001, name: "Elbise", paths: ["Moda", "Kadın", "Elbise"], leaf: true }], last: true });
    if (u.pathname === "/product/api/categories/6001/attributes")
      return json({ data: { baseAttributes: [{ id: "UrunAdi", name: "Ürün Adı", mandatory: true }, { id: "GarantiSuresi", name: "Garanti", mandatory: false, type: "string" }], attributes: [{ id: "renk", name: "Renk", mandatory: true, type: "enum" }], variantAttributes: [] } });
    if (u.pathname === "/product/api/categories/6001/attribute/renk/values") return json({ data: [{ value: "Siyah" }, { value: "Beyaz" }], last: true });
    if (u.pathname === "/product/api/products/import") return json({ success: true, data: { trackingId: "hb-takip-1" } });
    if (u.pathname === "/product/api/products/status/hb-takip-1") return json({ data: [{ merchantSku: "ELB-1", barcode: "8690000000001", productStatus: "Rejected", validationResults: [{ attributeName: "Image1", message: "Görsel çözünürlüğü düşük" }] }] });
  }
  if (u.hostname === "api.n11.com") {
    if (u.pathname === "/cdn/categories") return json({ categories: [{ id: 1000, name: "Giyim", subCategories: [{ id: 1001, name: "Elbise", subCategories: [] }] }] });
    if (u.pathname === "/cdn/category/1001/attribute")
      return json({ categoryAttributes: [{ attributeId: 1, attributeName: "Marka", isMandatory: true, isCustomValue: true, attributeValues: [] }, { attributeId: 2, attributeName: "Renk", isMandatory: false, attributeValues: [{ id: 21, value: "Kırmızı" }] }] });
    if (u.pathname === "/ms/product/tasks/product-create") return json({ id: 9001, status: "IN_QUEUE" });
    if (u.pathname === "/ms/product/task-details/page-query") return json({ status: "PROCESSED", skus: { content: [{ itemCode: "ELB-1", status: "SUCCESS", sku: { barcode: "8690000000001" } }] } });
  }
  if (u.hostname === "claude.test") {
    const b = JSON.parse(govde);
    expect(b.tool_choice).toEqual({ type: "tool", name: "urun_icerigi" });
    return json({
      content: [
        {
          type: "tool_use",
          id: "t",
          name: "urun_icerigi",
          input: { baslik: "Örnek Moda Keten Yazlık Elbise Midi Boy", aciklama: "Nefes alan keten kumaştan midi boy yazlık elbise.\nGünlük kullanıma uygun rahat kesim.", ozellikler: { Materyal: "Keten", Beden: "XXL", Renk: "Bej" } },
        },
      ],
      stop_reason: "tool_use",
      usage: { input_tokens: 10, output_tokens: 10 },
    });
  }
  return new Response("{}", { status: 404 });
}

d("Pazaryerinde ürün oluşturma", () => {
  let ham: postgres.Sql;
  let A: { firmaId: string; kullaniciId: string };
  let db: typeof import("@/db");
  let s: typeof import("@/db/schema");
  let cek: typeof import("@/modules/eticaret/cekirdek");
  let ls: typeof import("@/modules/eticaret/listeleme-servis");
  let urunId = "";
  const vt: import("@/modules/eticaret/cekirdek").Vt = (fn) => db.kiraciIslemi(A, fn);

  async function magazaBagla(platform: string, kimlik: Record<string, string>) {
    const g = cek.magazaAyarSemasi.parse({ ad: platform, stokGonder: true, fiyatGonder: false, siparisAl: true, siparisBelgeTuru: "siparis" });
    return vt(async (tx) => {
      await cek.magazaKaydet(tx, { firmaId: A.firmaId, kullaniciId: A.kullaniciId, platform, siteUrl: `https://${platform}.com`, kimlik, ayarlar: {}, g }, null);
      return (await cek.magazaGetir(tx, platform))!;
    });
  }

  beforeAll(async () => {
    ham = await veritabaniniHazirla();
    db = await import("@/db");
    s = await import("@/db/schema");
    cek = await import("@/modules/eticaret/cekirdek");
    ls = await import("@/modules/eticaret/listeleme-servis");
    const kayit = await import("@/modules/kayit/servis");
    A = await kayit.firmaKur(
      { telefon: "05321234567", sifre: "Sifre1234", kvkk: true, kosullar: true, firmaAdi: "Liste Moda", altAlanAdi: "liste-moda", adSoyad: "Leyla Moda", eposta: "leyla@moda.com" },
      { ip: null },
    );
    const stok = await import("@/modules/stok/servis");
    const { urunSemasi, stokHareketSemasi } = await import("@/modules/stok/sema");
    await vt(async (tx) => {
      const k = await (await import("@/modules/kiraci/arka-plan")).arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId);
      const t = await stok.tanimlar(tx);
      urunId = await stok.urunKaydet(
        tx,
        k,
        urunSemasi.parse({ ad: "Keten elbise", stokKodu: "ELB-1", barkod: "8690000000001", birimId: t.birimler[0]!.id, kdvOraniId: t.kdvOranlari.find((x) => x.oran === 10)!.id, alisFiyati: 300, satisFiyati: 899.9, kdvDahil: true, gorselUrl: "https://cdn.moda.com/elbise.jpg" }),
      );
      await stok.stokHareketiEkle(tx, k, stokHareketSemasi.parse({ urunId, depoId: await stok.varsayilanDepo(tx), tip: "giris", miktar: "7" }));
    });
    for (const p of ["trendyol", "hepsiburada", "n11"]) await db.sistemIslemi((tx) => tx.insert(s.firmaEklentileri).values({ firmaId: A.firmaId, eklentiKod: p }).onConflictDoNothing());
    (await import("@/modules/eticaret/listeleme")).agacOnbellegiSifirla();
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL, init?: RequestInit) => sahte(String(url), init)));
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await ham?.end();
  });

  it("Trendyol: kategori arar, özellik değerlerini tamamlar, gönderir; onaylanınca yayında olur", async () => {
    const m = await magazaBagla("trendyol", { saticiId: "777", apiKey: "anahtar", apiSecret: "gizli" });
    const kanal = (await import("@/modules/eticaret/kanallar")).kanalHaritasi.get("trendyol")!;
    expect(await kanal.listeleme!.kategoriAra(cek.kimlikCoz(m), "kadin elbise")).toEqual([{ id: "101", ad: "Kadın > Giyim > Elbise" }]);
    expect(await kanal.listeleme!.kategoriAra(cek.kimlikCoz(m), "kulak")).toEqual([{ id: "201", ad: "Elektronik > Kulaklık" }]);

    const oz = await ls.kategoriOzellikleri(vt, m.id, "101");
    expect(oz.map((o) => [o.ad, o.zorunlu, o.degerler?.length ?? null])).toEqual([
      ["Renk", true, null],
      ["Beden", true, 2],
      ["Materyal", false, 2],
    ]);
    const v2 = istekler.find((x) => x.url.includes("/categories/101/attributes/338/values"))!;
    expect(v2.basliklar.storeFrontCode).toBe("TR");

    const form = ls.listelemeSemasi.parse({
      magazaId: m.id,
      kategoriId: "101",
      kategoriAdi: "Kadın > Giyim > Elbise",
      markaId: "555",
      markaAdi: "Örnek Moda",
      baslik: "Örnek Moda Keten Elbise",
      aciklama: "Keten kumaş, midi boy, yazlık elbise. Rahat kesim, günlük kullanım için.",
      ozellikler: [{ id: "47", ad: "Renk", deger: "Bej" }],
      listeFiyati: "1199",
      desi: "2",
      hazirlikGun: "1",
    });
    await expect(ls.listelemeGonder(vt, A.firmaId, urunId, form)).rejects.toThrow(/Zorunlu özellikler boş: Beden/);
    const [hatali] = await vt((tx) => tx.select().from(s.pazaryeriListeleri));
    expect(hatali).toBeUndefined(); // doğrulama hatası kayıt açmaz

    form.ozellikler.push({ id: "338", ad: "Beden", degerId: "4872", deger: "M" });
    expect(await ls.listelemeGonder(vt, A.firmaId, urunId, form)).toBe("batch-1");
    const g = JSON.parse(istekler.find((x) => x.url.endsWith("/v2/products"))!.govde).items[0];
    expect(g).toMatchObject({
      barcode: "8690000000001",
      productMainId: "ELB-1",
      stockCode: "ELB-1",
      brandId: 555,
      categoryId: 101,
      quantity: 7,
      salePrice: 899.9,
      listPrice: 1199,
      vatRate: 10,
      dimensionalWeight: 2,
      deliveryOption: { deliveryDuration: 1 },
      images: [{ url: "https://cdn.moda.com/elbise.jpg" }],
      attributes: [{ attributeId: 47, customAttributeValue: "Bej" }, { attributeId: 338, attributeValueId: 4872 }],
    });

    // Onay bekleniyor → değişmez; tamamlanınca yayında
    expect(await ls.listelemeDurumlariniYenile(vt, m, kanal)).toEqual({ yayinda: 0, hata: 0 });
    tyBatch = "COMPLETED";
    expect(await ls.listelemeDurumlariniYenile(vt, m, kanal)).toEqual({ yayinda: 1, hata: 0 });
    const [r] = await vt((tx) => ls.urunListelemeleri(tx, urunId));
    expect(r).toMatchObject({ durum: "yayinda", platform: "trendyol", markaAdi: "Örnek Moda" });
  });

  it("Hepsiburada: ürün JSON dosyası olarak yüklenir; reddedilen ürünün nedeni saklanır", async () => {
    const m = await magazaBagla("hepsiburada", { merchantId: "hb-1", kullanici: "kul", sifre: "sif", userAgent: "liste_dev" });
    const kanal = (await import("@/modules/eticaret/kanallar")).kanalHaritasi.get("hepsiburada")!;
    expect(await kanal.listeleme!.kategoriAra(cek.kimlikCoz(m), "elbise")).toEqual([{ id: "6001", ad: "Moda > Kadın > Elbise" }]);
    const oz = await ls.kategoriOzellikleri(vt, m.id, "6001");
    // Temel alanlar (ürün adı vb.) ERP'den gelir, formda sorulmaz
    expect(oz.map((o) => o.id)).toEqual(["renk", "GarantiSuresi"]);
    expect(oz[0]!.degerler).toEqual([{ id: "Siyah", ad: "Siyah" }, { id: "Beyaz", ad: "Beyaz" }]);
    await expect(ls.listelemeGonder(vt, A.firmaId, urunId, ls.listelemeSemasi.parse({ magazaId: m.id, kategoriId: "6001", baslik: "Keten Elbise", aciklama: "Keten kumaş, midi boy, yazlık elbise; rahat kesim." }))).rejects.toThrow(/Markayı/);
    const takip = await ls.listelemeGonder(
      vt,
      A.firmaId,
      urunId,
      ls.listelemeSemasi.parse({ magazaId: m.id, kategoriId: "6001", markaAdi: "Örnek Moda", baslik: "Keten Elbise", aciklama: "Keten kumaş, midi boy, yazlık elbise; rahat kesim.", ozellikler: [{ id: "renk", ad: "Renk", degerId: "Siyah", deger: "Siyah" }] }),
    );
    expect(takip).toBe("hb-takip-1");
    const dosya = JSON.parse(istekler.find((x) => x.url.endsWith("/products/import"))!.dosya!);
    expect(dosya[0]).toMatchObject({ categoryId: 6001, merchant: "hb-1", attributes: { merchantSku: "ELB-1", Barcode: "8690000000001", Marka: "Örnek Moda", price: "899,90", stock: "7", tax_vat_rate: "10", Image1: "https://cdn.moda.com/elbise.jpg", renk: "Siyah" } });
    expect(await ls.listelemeDurumlariniYenile(vt, m, kanal)).toEqual({ yayinda: 0, hata: 1 });
    const r = (await vt((tx) => ls.urunListelemeleri(tx, urunId))).find((x) => x.platform === "hepsiburada")!;
    expect(r).toMatchObject({ durum: "hata", hata: "Image1: Görsel çözünürlüğü düşük" });
  });

  it("N11: teslimat şablonu zorunlu; marka özellik olarak gider", async () => {
    const m = await magazaBagla("n11", { appKey: "ak", appSecret: "as" });
    const kanal = (await import("@/modules/eticaret/kanallar")).kanalHaritasi.get("n11")!;
    const temel = { magazaId: m.id, kategoriId: "1001", baslik: "Keten Elbise", aciklama: "Keten kumaş, midi boy, yazlık elbise; rahat kesim.", ozellikler: [{ id: "1", ad: "Marka", deger: "Örnek Moda" }] };
    await expect(ls.listelemeGonder(vt, A.firmaId, urunId, ls.listelemeSemasi.parse(temel))).rejects.toThrow(/teslimat şablonu/);
    expect(await ls.listelemeGonder(vt, A.firmaId, urunId, ls.listelemeSemasi.parse({ ...temel, ek: { teslimatSablonu: "Standart" } }))).toBe("9001");
    const sku = JSON.parse(istekler.find((x) => x.url.endsWith("/tasks/product-create"))!.govde).payload.skus[0];
    expect(sku).toMatchObject({ categoryId: 1001, shipmentTemplate: "Standart", stockCode: "ELB-1", quantity: 7, attributes: [{ id: 1, valueId: null, customValue: "Örnek Moda" }], images: [{ url: "https://cdn.moda.com/elbise.jpg", order: 1 }] });
    expect(await ls.listelemeDurumlariniYenile(vt, m, kanal)).toEqual({ yayinda: 1, hata: 0 });
  });

  it("Yapay zekâ önerisi: seçenekli özellikte listede olmayan değer atılır", async () => {
    const { urunIcerigiOner } = await import("@/modules/asistan/servis");
    const r = await urunIcerigiOner(vt, A.firmaId, {
      ad: "Keten elbise",
      kategori: "Kadın > Giyim > Elbise",
      pazaryeri: "Trendyol",
      gorselUrl: "https://cdn.moda.com/elbise.jpg",
      ozellikler: [
        { id: "14", ad: "Materyal", zorunlu: false, secenekler: ["Keten", "Pamuk"] },
        { id: "338", ad: "Beden", zorunlu: true, secenekler: ["M", "L"] },
        { id: "47", ad: "Renk", zorunlu: true },
      ],
    });
    expect(r.ozellikler).toEqual({ Materyal: "Keten", Renk: "Bej" });
    expect(r.baslik.length).toBeLessThanOrEqual(100);
    const istek = JSON.parse(istekler.find((x) => x.url.includes("claude.test"))!.govde);
    expect(istek.messages[0].content[0]).toEqual({ type: "image", source: { type: "url", url: "https://cdn.moda.com/elbise.jpg" } });
    void eq;
  });
});
