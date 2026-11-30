/**
 * E-TİCARET (WooCommerce) ve SİTE İZLEME — sahte bir WooCommerce API'si ile uçtan uca:
 * ürün aktarma, stok/fiyat gönderme, sipariş alma (tekrar alınmaz), kiracı izolasyonu ve SSRF koruması.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type postgres from "postgres";
import { testDbVar, veritabaniniHazirla } from "../yardimci/veritabani";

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

d("e-ticaret ve site izleme", () => {
  let ham: postgres.Sql;
  let A: { firmaId: string; kullaniciId: string };
  let B: { firmaId: string; kullaniciId: string };
  let db: typeof import("@/db");
  let s: typeof import("@/db/schema");
  let woo: typeof import("@/modules/woocommerce/servis");
  let stok: typeof import("@/modules/stok/servis");
  let stokSema: typeof import("@/modules/stok/sema");
  let magaza: import("@/modules/woocommerce/servis").Magaza;

  const paket = { kod: "pro", ad: "Pro", moduller: ["stok", "cari", "satis", "kasa", "raporlar", "eklentiler"], kullaniciLimiti: 5, urunLimiti: 5000, depoLimiti: 1 };
  const vtA: import("@/modules/woocommerce/servis").Vt = (fn) => db.kiraciIslemi({ firmaId: A.firmaId, kullaniciId: A.kullaniciId }, fn);

  beforeAll(async () => {
    ham = await veritabaniniHazirla();
    db = await import("@/db");
    s = await import("@/db/schema");
    woo = await import("@/modules/woocommerce/servis");
    stok = await import("@/modules/stok/servis");
    stokSema = await import("@/modules/stok/sema");
    const kayit = await import("@/modules/kayit/servis");
    const ortak = { telefon: "05321234567", sifre: "Sifre1234", kvkk: true as const, kosullar: true as const };
    A = await kayit.firmaKur({ ...ortak, firmaAdi: "A Mağaza", altAlanAdi: "a-magaza", adSoyad: "Ali Yılmaz", eposta: "ali@a.com" }, { ip: null });
    B = await kayit.firmaKur({ ...ortak, firmaAdi: "B Mağaza", altAlanAdi: "b-magaza", adSoyad: "Bora Kaya", eposta: "bora@b.com" }, { ip: null });
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL, init?: RequestInit) => sahteWoo(String(url), init)));

    await vtA(async (tx) => {
      const g = woo.magazaSemasi.parse({ ad: "Web", siteUrl: "https://magaza.ornek.com", anahtar: "ck_" + "a".repeat(40), gizli: "cs_" + "b".repeat(40), stokGonder: true, fiyatGonder: true, siparisAl: true, siparisBelgeTuru: "siparis" });
      await woo.magazaKaydet(tx, A.firmaId, A.kullaniciId, g, null);
      magaza = (await woo.magazaGetir(tx))!;
    });
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await ham?.end();
  });

  it("anahtarlar şifreli saklanır ve başka firma mağazayı göremez", async () => {
    expect(magaza.anahtarSifreli).not.toContain("ck_");
    const bGorur = await db.kiraciIslemi({ firmaId: B.firmaId, kullaniciId: B.kullaniciId }, (tx) => tx.select().from(s.eticaretMagazalari));
    expect(bGorur).toHaveLength(0);
  });

  it("bağlantı testi ve yanlış anahtar", async () => {
    expect((await woo.baglantiTesti(woo.baglanti(magaza))).paraBirimi).toBe("TRY");
    await expect(woo.baglantiTesti({ siteUrl: magaza.siteUrl, anahtar: "ck_yanlis", gizli: "cs_yanlis" })).rejects.toThrow(/anahtar/i);
  });

  it("ürünleri aktarır: basit + varyasyonlar, gruplu ürün atlanır; ikinci kez çalışınca yeni ürün açmaz", async () => {
    const r = await woo.urunleriIceAktar(vtA, magaza, true);
    expect(r).toMatchObject({ eklenen: 3, eslesen: 0, atlanan: 1, toplam: 3 });
    const urunler = await vtA((tx) => tx.select({ stokKodu: s.urunler.stokKodu, ad: s.urunler.ad, fiyat: s.urunler.satisFiyatiKurus }).from(s.urunler));
    expect(urunler.map((u) => u.stokKodu).sort()).toEqual(["KUPA-1", "TS-M", "TS-S"]);
    expect(urunler.find((u) => u.stokKodu === "TS-S")?.ad).toBe("Tişört - S");
    expect(urunler.find((u) => u.stokKodu === "KUPA-1")?.fiyat).toBe(12000);
    // açılış stoğu girildi
    const kupa = await vtA((tx) => tx.select().from(s.urunler).where(eq(s.urunler.stokKodu, "KUPA-1")));
    const bakiye = await vtA((tx) => stok.stokBakiyeleri(tx, kupa[0]!.id));
    expect(bakiye.reduce((a, b) => a + Number(b.miktar), 0)).toBe(7);
    const tekrar = await woo.urunleriIceAktar(vtA, magaza, true);
    expect(tekrar).toMatchObject({ eklenen: 0, eslesen: 3 });
  });

  it("stok ve fiyatı yalnız değişenler için mağazaya gönderir (basit ürünler ve varyasyonlar ayrı toplu istekte)", async () => {
    gonderilenler.length = 0;
    const r1 = await woo.stokGonder(vtA, magaza);
    expect(r1.gonderilen).toBe(3);
    const basit = gonderilenler.find((g) => g.yol === "products/batch")!.govde as { update: { id: number; stock_quantity: number; regular_price: string }[] };
    expect(basit.update[0]).toMatchObject({ id: 11, stock_quantity: 7, regular_price: "120.00" });
    expect(gonderilenler.some((g) => g.yol === "products/12/variations/batch")).toBe(true);
    // değişiklik yoksa hiçbir şey gönderilmez
    gonderilenler.length = 0;
    expect((await woo.stokGonder(vtA, magaza)).gonderilen).toBe(0);
    expect(gonderilenler).toHaveLength(0);
    // stok çıkışı → yalnız o ürün gider
    const [kupa] = await vtA((tx) => tx.select().from(s.urunler).where(eq(s.urunler.stokKodu, "KUPA-1")));
    const depo = await vtA((tx) => stok.varsayilanDepo(tx));
    await vtA(async (tx) => {
      const k = { firma: { id: A.firmaId, ad: "", altAlanAdi: "", durum: "aktif", logoUrl: null }, kullanici: { id: A.kullaniciId, ad: "", eposta: "", superAdmin: false }, paket };
      await stok.stokHareketiEkle(tx, k, stokSema.stokHareketSemasi.parse({ urunId: kupa!.id, depoId: depo, tip: "cikis", miktar: "2" }));
    });
    const r2 = await woo.stokGonder(vtA, magaza, [kupa!.id]);
    expect(r2.gonderilen).toBe(1);
    expect((gonderilenler[0]!.govde as { update: { stock_quantity: number }[] }).update[0]!.stock_quantity).toBe(5);
  });

  it("siparişleri alır: cari açar, KDV dahil fiyatla sipariş belgesi kesip onaylar; bekleyen ödeme alınmaz; tekrar alınmaz", async () => {
    SIPARISLER = [siparis(1, "processing"), siparis(2, "pending")];
    const r = await woo.siparisleriAl(vtA, magaza);
    expect(r).toEqual({ alinan: 1, hatali: 0 });
    const kayit = await vtA((tx) => tx.select().from(s.eticaretSiparisleri));
    expect(kayit).toHaveLength(1);
    expect(kayit[0]).toMatchObject({ uzakNo: "1001", durum: "aktarildi", toplamKurus: 29000 });
    const [belge] = await vtA((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, kayit[0]!.belgeId!)));
    expect(belge).toMatchObject({ tur: "siparis", yon: "satis", durum: "onaylandi", genelToplamKurus: 29000 });
    const [cari] = await vtA((tx) => tx.select().from(s.cariler).where(eq(s.cariler.id, kayit[0]!.cariId!)));
    expect(cari).toMatchObject({ unvan: "Ayşe Demir", eposta: "ayse@ornek.com" });
    // aynı sipariş ikinci kez gelirse yeni belge açılmaz
    const tekrar = await woo.siparisleriAl(vtA, magaza);
    expect(tekrar.alinan).toBe(0);
    expect(await vtA((tx) => tx.select().from(s.belgeler))).toHaveLength(1);
  });

  it("Woo vergi hesapladıysa KDV hariç fiyat ve %20 ile yazılır; aynı müşteri yeniden açılmaz", async () => {
    const belgeId = await vtA((tx) => woo.siparisIsle(tx, magaza, siparis(3, "completed", true) as never));
    const satirlar = await vtA((tx) => tx.select().from(s.belgeSatirlari).where(eq(s.belgeSatirlari.belgeId, belgeId!)));
    expect(satirlar.map((x) => x.kdvOrani)).toEqual([20, 20]);
    const [belge] = await vtA((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, belgeId!)));
    expect(belge!.genelToplamKurus).toBe(26400);
    expect(await vtA((tx) => tx.select().from(s.cariler).where(eq(s.cariler.eposta, "ayse@ornek.com")))).toHaveLength(1);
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
