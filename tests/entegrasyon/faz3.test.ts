/**
 * Kargo (Geliver), Paraşüt aktarımı, Ticimax (SOAP), İdeasoft (OAuth), Google Drive yedeği — sahte API'lerle.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type postgres from "postgres";
import { testDbVar, veritabaniniHazirla } from "../yardimci/veritabani";

process.env.GOOGLE_CLIENT_ID = "google-istemci";
process.env.GOOGLE_CLIENT_SECRET = "google-gizli";

const d = testDbVar ? describe : describe.skip;
const json = (v: unknown, durum = 200) => new Response(JSON.stringify(v), { status: durum, headers: { "content-type": "application/json" } });
const xml = (v: string) => new Response(v, { status: 200, headers: { "content-type": "text/xml" } });
const istekler: { url: string; yontem: string; govde: string; basliklar: Record<string, string> }[] = [];
const bul = (parca: string, yontem?: string) => istekler.filter((x) => x.url.includes(parca) && (!yontem || x.yontem === yontem));

/* ------------------------------ Ticimax WSDL / SOAP ------------------------------ */
const DC = "http://schemas.datacontract.org/2004/07/Ticimax.Model";
const wsdl = (op: string[], tipler: string) => `<?xml version="1.0"?>
<wsdl:definitions targetNamespace="http://tempuri.org/" xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/" xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/" xmlns:xs="http://www.w3.org/2001/XMLSchema">
<wsdl:types>
<xs:schema elementFormDefault="qualified" targetNamespace="http://tempuri.org/" xmlns:q="${DC}">${op.join("")}</xs:schema>
<xs:schema elementFormDefault="qualified" targetNamespace="${DC}" xmlns:tns="${DC}">${tipler}</xs:schema>
</wsdl:types>
<wsdl:binding name="B">${op
  .map((o) => /name="(\w+)"/.exec(o)![1]!)
  .map((n) => `<wsdl:operation name="${n}"><soap:operation soapAction="http://tempuri.org/IServis/${n}" style="document"/></wsdl:operation>`)
  .join("")}</wsdl:binding>
</wsdl:definitions>`;
const islemOgesi = (ad: string, p: [string, string][]) => `<xs:element name="${ad}"><xs:complexType><xs:sequence>${p.map(([n, t]) => `<xs:element minOccurs="0" name="${n}" type="${t}"/>`).join("")}</xs:sequence></xs:complexType></xs:element>`;
const tip = (ad: string, alanlar: string[], taban?: string) =>
  taban
    ? `<xs:complexType name="${ad}"><xs:complexContent><xs:extension base="tns:${taban}"><xs:sequence>${alanlar.map((a) => `<xs:element minOccurs="0" name="${a}" type="xs:string"/>`).join("")}</xs:sequence></xs:extension></xs:complexContent></xs:complexType>`
    : `<xs:complexType name="${ad}"><xs:sequence>${alanlar.map((a) => `<xs:element minOccurs="0" name="${a}" type="xs:string"/>`).join("")}</xs:sequence></xs:complexType>`;

const URUN_WSDL = wsdl(
  [
    islemOgesi("SelectUrun", [["UyeKodu", "xs:string"], ["f", "q:UrunFiltre"], ["s", "q:UrunSayfalama"]]),
    islemOgesi("StokAdediGuncelle", [["UyeKodu", "xs:string"], ["urunler", "q:ArrayOfVaryasyon"]]),
    islemOgesi("VaryasyonGuncelle", [["UyeKodu", "xs:string"], ["varyasyon", "q:Varyasyon"], ["ayar", "q:VaryasyonAyar"]]),
  ],
  tip("UrunFiltre", ["Aktif", "Firsat", "Indirimli", "KategoriID", "MarkaID", "TedarikciID", "UrunKartiID", "Vitrin"]) +
    tip("UrunSayfalama", ["BaslangicIndex", "KayitSayisi", "SiralamaDeger", "SiralamaYonu"]) +
    tip("TemelNesne", ["ID"]) +
    tip("Varyasyon", ["KdvDahil", "KdvOrani", "ParaBirimiID", "SatisFiyati", "StokAdedi", "StokKodu"], "TemelNesne") +
    tip("VaryasyonAyar", ["SatisFiyatiGuncelle", "StokAdediGuncelle"]) +
    `<xs:complexType name="ArrayOfVaryasyon"><xs:sequence><xs:element minOccurs="0" maxOccurs="unbounded" name="Varyasyon" type="tns:Varyasyon"/></xs:sequence></xs:complexType>`,
);
const SIPARIS_WSDL = wsdl(
  [islemOgesi("SelectSiparis", [["UyeKodu", "xs:string"], ["f", "q:WebSiparisFiltre"], ["s", "q:WebSiparisSayfalama"]])],
  tip("WebSiparisFiltre", ["EntegrasyonAktarildi", "OdemeDurumu", "SiparisDurumu", "SiparisID", "SiparisTarihiBas", "SiparisTarihiSon", "UyeID"]) +
    tip("WebSiparisSayfalama", ["BaslangicIndex", "KayitSayisi", "SiralamaDegeri", "SiralamaYonu"]),
);
const zarf = (ic: string) => `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>${ic}</s:Body></s:Envelope>`;
const URUNLER = zarf(`<SelectUrunResponse xmlns="http://tempuri.org/"><SelectUrunResult xmlns:a="${DC}" xmlns:i="http://www.w3.org/2001/XMLSchema-instance">
<a:UrunKarti><a:ID>10</a:ID><a:Resimler xmlns:b="http://schemas.microsoft.com/2003/10/Serialization/Arrays"><b:string>https://img.ticimagaza.com/1.jpg</b:string></a:Resimler><a:UrunAdi>Keten Gömlek</a:UrunAdi>
<a:Varyasyonlar>
<a:Varyasyon><a:ID>101</a:ID><a:Barkod>8690000000101</a:Barkod><a:KdvDahil>true</a:KdvDahil><a:KdvOrani>10</a:KdvOrani><a:ParaBirimiID>1</a:ParaBirimiID><a:SatisFiyati>550</a:SatisFiyati><a:StokAdedi>4</a:StokAdedi><a:StokKodu>GOM-M</a:StokKodu></a:Varyasyon>
<a:Varyasyon><a:ID>102</a:ID><a:KdvDahil>false</a:KdvDahil><a:KdvOrani>10</a:KdvOrani><a:ParaBirimiID>1</a:ParaBirimiID><a:SatisFiyati>500</a:SatisFiyati><a:StokAdedi>2</a:StokAdedi><a:StokKodu>GOM-L</a:StokKodu></a:Varyasyon>
</a:Varyasyonlar></a:UrunKarti></SelectUrunResult></SelectUrunResponse>`);
const SIPARISLER = zarf(`<SelectSiparisResponse xmlns="http://tempuri.org/"><SelectSiparisResult xmlns:a="${DC}">
<a:WebSiparis><a:ID>5001</a:ID><a:SiparisNo>TCM-5001</a:SiparisNo><a:SiparisTarihi>2026-11-29T14:30:00</a:SiparisTarihi><a:SiparisDurumu>2</a:SiparisDurumu><a:OdemeDurumu>1</a:OdemeDurumu>
<a:AdiSoyadi>Selin Arslan</a:AdiSoyadi><a:Mail>selin@ornek.com</a:Mail><a:SiparisToplamTutari>1144</a:SiparisToplamTutari><a:KargoTutari>44</a:KargoTutari><a:IndirimTutari>0</a:IndirimTutari>
<a:TeslimatAdresi><a:Adres>Bağdat Cd. No:5 D:3</a:Adres><a:AliciAdi>Selin Arslan</a:AliciAdi><a:AliciTelefon>0532 111 22 33</a:AliciTelefon><a:Il>İstanbul</a:Il><a:Ilce>Kadıköy</a:Ilce></a:TeslimatAdresi>
<a:FaturaAdresi><a:Adres>Bağdat Cd. No:5</a:Adres><a:Il>İstanbul</a:Il><a:Ilce>Kadıköy</a:Ilce></a:FaturaAdresi>
<a:Urunler><a:WebSiparisUrun><a:UrunID>101</a:UrunID><a:UrunKartiID>10</a:UrunKartiID><a:StokKodu>GOM-M</a:StokKodu><a:UrunAdi>Keten Gömlek M</a:UrunAdi><a:Adet>2</a:Adet><a:Tutar>500</a:Tutar><a:KdvOrani>10</a:KdvOrani><a:KdvTutari>50</a:KdvTutari></a:WebSiparisUrun></a:Urunler>
</a:WebSiparis>
<a:WebSiparis><a:ID>5002</a:ID><a:SiparisDurumu>3</a:SiparisDurumu><a:OdemeDurumu>0</a:OdemeDurumu><a:SiparisToplamTutari>10</a:SiparisToplamTutari></a:WebSiparis>
</SelectSiparisResult></SelectSiparisResponse>`);

/* ------------------------------ Sahte ağ ------------------------------ */
let geliverTakip = "PRE_TRANSIT";
let teklifTamam = false;
function sahte(url: string, init?: RequestInit): Response {
  const u = new URL(url);
  const yontem = init?.method ?? "GET";
  const govde = init?.body instanceof Uint8Array ? Buffer.from(init.body).toString("latin1") : String(init?.body ?? "");
  const h = (init?.headers ?? {}) as Record<string, string>;
  istekler.push({ url, yontem, govde, basliklar: h });

  if (u.hostname === "api.geliver.io") {
    if (h.Authorization !== "Bearer geliver-anahtari-1234567890") return json({ result: false, message: "Unauthorized" }, 401);
    if (u.pathname === "/api/v1/addresses") return json({ result: true, data: [{ id: "adr-1", shortName: "Depo", cityName: "İstanbul", districtName: "Ümraniye", isRecipientAddress: false, isDefault: true }] });
    if (u.pathname === "/api/v1/shipments" && yontem === "POST") return json({ result: true, data: { id: "shp-1", offers: { percentageCompleted: 40 } } });
    if (u.pathname === "/api/v1/shipments/shp-1" && yontem === "GET") {
      if (!teklifTamam) {
        teklifTamam = true;
        return json({
          result: true,
          data: {
            id: "shp-1",
            offers: {
              percentageCompleted: 100,
              cheapest: { id: "of-mng", providerCode: "MNG_STANDART", totalAmount: "79.90" },
              fastest: { id: "of-yk", providerCode: "YURTICI_STANDART", totalAmount: "95.00" },
              list: [
                { id: "of-mng", providerCode: "MNG_STANDART", totalAmount: "79.90" },
                { id: "of-yk", providerCode: "YURTICI_STANDART", totalAmount: "95.00" },
              ],
            },
          },
        });
      }
      return json({ result: true, data: { id: "shp-1", providerCode: "YURTICI_STANDART", trackingNumber: "YK-777", labelURL: "https://cdn.geliver.io/etiket.pdf", trackingUrl: "https://takip.geliver.io/YK-777", trackingStatus: { trackingStatusCode: geliverTakip } } });
    }
    if (u.pathname === "/api/v1/transactions") {
      const offer = (JSON.parse(govde) as { offerID: string }).offerID;
      return json({ result: true, data: { isPayed: true, shipment: { id: "shp-1", providerCode: offer === "of-yk" ? "YURTICI_STANDART" : "MNG_STANDART", barcode: "BRK-1", trackingNumber: "YK-777", labelURL: "https://cdn.geliver.io/etiket.pdf", trackingUrl: "https://takip.geliver.io/YK-777" } } });
    }
  }

  if (u.hostname === "api.parasut.com") {
    if (u.pathname === "/oauth/token") {
      const p = new URLSearchParams(govde);
      if (p.get("password") !== "parasut-sifre") return json({ error: "invalid_grant" }, 401);
      return json({ access_token: "ps-erisim", expires_in: 7200, refresh_token: "ps-yenile" });
    }
    if (h.Authorization !== "Bearer ps-erisim") return json({ errors: [{ title: "yetkisiz" }] }, 401);
    if (u.pathname === "/v4/123456/contacts" && yontem === "GET") return json({ data: [], meta: { total_count: 0 } });
    if (u.pathname === "/v4/123456/contacts") return json({ data: { id: "cari-9", type: "contacts", attributes: {} } }, 201);
    if (u.pathname === "/v4/123456/products" && yontem === "GET") return json({ data: [] });
    if (u.pathname === "/v4/123456/products") return json({ data: { id: "urun-9", type: "products", attributes: {} } }, 201);
    if (u.pathname === "/v4/123456/sales_invoices") return json({ data: { id: "fatura-9", type: "sales_invoices", attributes: {} } }, 201);
  }

  if (u.hostname === "www.ticimagaza.com") {
    if (u.search === "?singleWsdl") return xml(u.pathname.includes("UrunServis") ? URUN_WSDL : SIPARIS_WSDL);
    if (!govde.includes("<UyeKodu>ticimax-yetki-kodu</UyeKodu>")) return xml(zarf(`<s:Fault><faultcode>s:Client</faultcode><faultstring>Yetkisiz uye kodu</faultstring></s:Fault>`));
    const op = (h.SOAPAction ?? "").replace(/"/g, "").split("/").pop();
    if (op === "SelectUrun") return xml(Number(/BaslangicIndex>(\d+)/.exec(govde)?.[1] ?? 0) === 0 ? URUNLER : zarf(`<SelectUrunResponse xmlns="http://tempuri.org/"><SelectUrunResult/></SelectUrunResponse>`));
    if (op === "SelectSiparis") return xml(SIPARISLER);
    if (op === "StokAdediGuncelle") return xml(zarf(`<StokAdediGuncelleResponse xmlns="http://tempuri.org/"/>`));
    if (op === "VaryasyonGuncelle") return xml(zarf(`<VaryasyonGuncelleResponse xmlns="http://tempuri.org/"><VaryasyonGuncelleResult/></VaryasyonGuncelleResponse>`));
  }

  if (u.hostname === "magazam.myideasoft.com") {
    if (u.pathname === "/oauth/v2/token") {
      const p = new URLSearchParams(govde);
      if (p.get("grant_type") === "refresh_token" && p.get("refresh_token") === "ids-yenile-1") return json({ access_token: "ids-erisim-2", refresh_token: "ids-yenile-2", expires_in: 86400 });
      return json({ error: "invalid_grant" }, 400);
    }
    if (h.Authorization !== "Bearer ids-erisim-2") return json({ error: "unauthorized" }, 401);
    if (u.pathname === "/admin-api/products" && yontem === "GET")
      return u.searchParams.get("page") === "1"
        ? json([{ id: 5, name: "Seramik Vazo", sku: "VAZO-1", barcode: null, stockAmount: 7, price1: 300, tax: 20, taxIncluded: 0, images: [{ originalUrl: "//magazam.myideasoft.com/vazo.jpg" }] }])
        : json([]);
    if (u.pathname === "/admin-api/products/5" && yontem === "PUT") return json({ id: 5 });
    if (u.pathname === "/admin-api/orders")
      return json([
        {
          id: 900,
          transactionId: "IDS-900",
          customerFirstname: "Ece",
          customerSurname: "Yurt",
          customerEmail: "ece@ornek.com",
          customerPhone: "05551112233",
          status: "approved",
          paymentStatus: "success",
          finalAmount: 750,
          shippingAmount: 30,
          createdAt: "2026-11-29 10:00:00",
          updatedAt: "2026-11-29 10:05:00",
          orderItems: [{ productName: "Seramik Vazo", productSku: "VAZO-1", productPrice: 300, productQuantity: 2, productTax: 20, product: { id: 5 } }],
          shippingAddress: { firstname: "Ece", surname: "Yurt", location: "Ankara", subLocation: "Çankaya", address: "Tunalı Hilmi Cd. 10", mobilePhoneNumber: "05551112233" },
        },
      ]);
  }

  if (u.hostname === "oauth2.googleapis.com" && u.pathname === "/token") {
    const p = new URLSearchParams(govde);
    if (p.get("client_id") !== "google-istemci") return json({ error: "invalid_client" }, 401);
    if (p.get("grant_type") === "refresh_token") return p.get("refresh_token") === "g-yenile" ? json({ access_token: "g-erisim" }) : json({ error: "invalid_grant" }, 400);
    return json({ access_token: "g-erisim", refresh_token: "g-yenile" });
  }
  if (u.hostname === "www.googleapis.com") {
    if (h.Authorization !== "Bearer g-erisim") return json({ error: { message: "yetkisiz" } }, 401);
    if (u.pathname === "/drive/v3/about") return json({ user: { emailAddress: "yedek@firma.com" } });
    if (u.pathname === "/drive/v3/files" && yontem === "GET") return json({ files: (u.searchParams.get("q") ?? "").includes("in parents") ? Array.from({ length: 32 }, (_, i) => ({ id: `eski-${i}` })) : [] });
    if (u.pathname === "/drive/v3/files" && yontem === "POST") return json({ id: "klasor-1" });
    if (u.pathname === "/upload/drive/v3/files") return json({ id: "dosya-1" });
    if (u.pathname.startsWith("/drive/v3/files/") && yontem === "DELETE") return new Response(null, { status: 204 });
  }
  return new Response("{}", { status: 404 });
}

d("Faz 3 entegrasyonları", () => {
  let ham: postgres.Sql;
  let A: { firmaId: string; kullaniciId: string };
  let db: typeof import("@/db");
  let s: typeof import("@/db/schema");
  let cek: typeof import("@/modules/eticaret/cekirdek");
  let bag: typeof import("@/modules/baglanti/servis");
  let ticimax: import("@/modules/eticaret/kanal").Kanal;
  let ideasoft: import("@/modules/eticaret/kanal").Kanal;
  let magaza: import("@/modules/eticaret/cekirdek").Magaza;
  const vt: import("@/modules/eticaret/cekirdek").Vt = (fn) => db.kiraciIslemi(A, fn);

  async function eklentiAc(kod: string) {
    await db.sistemIslemi((tx) => tx.insert(s.firmaEklentileri).values({ firmaId: A.firmaId, eklentiKod: kod }).onConflictDoNothing());
  }
  async function hesapBagla(tur: string, kimlik: Record<string, string>, ayarlar: Record<string, unknown> = {}) {
    await vt(async (tx) => bag.hesapKaydet(tx, { firmaId: A.firmaId, kullaniciId: A.kullaniciId, tur, kimlik, ayarlar }, await bag.hesapGetir(tx, tur)));
  }

  beforeAll(async () => {
    ham = await veritabaniniHazirla();
    db = await import("@/db");
    s = await import("@/db/schema");
    cek = await import("@/modules/eticaret/cekirdek");
    bag = await import("@/modules/baglanti/servis");
    const k = await import("@/modules/eticaret/kanallar");
    ticimax = k.kanalHaritasi.get("ticimax")!;
    ideasoft = k.kanalHaritasi.get("ideasoft")!;
    const kayit = await import("@/modules/kayit/servis");
    A = await kayit.firmaKur(
      { telefon: "05321234567", sifre: "Sifre1234", kvkk: true, kosullar: true, firmaAdi: "Faz Üç Ltd", altAlanAdi: "faz-uc", adSoyad: "Fatma Üç", eposta: "fatma@faz.com" },
      { ip: null },
    );
    for (const e of ["ticimax", "ideasoft", "kargo", "parasut", "drive_yedek"]) await eklentiAc(e);
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL, init?: RequestInit) => sahte(String(url), init)));
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await ham?.end();
  });

  it("il adları ve plaka kodları", async () => {
    const { ILLER, ilBul, adrestenIl } = await import("@/lib/iller");
    expect(ILLER).toHaveLength(81);
    expect(ilBul("İSTANBUL")).toEqual({ ad: "İstanbul", kod: "34" });
    expect(ilBul("TR06")).toEqual({ ad: "Ankara", kod: "06" });
    expect(ilBul("icel")?.ad).toBe("Mersin");
    expect(ilBul("Düzce")?.kod).toBe("81");
    expect(adrestenIl("Atatürk Mah. 5. Sk. No 3 Nilüfer / Bursa")).toEqual({ il: { ad: "Bursa", kod: "16" }, ilce: "Nilüfer" });
  });

  it("OAuth durum değeri: başka kullanıcı ve bozulmuş imza reddedilir", async () => {
    const o = await import("@/lib/oauth-durum");
    const d1 = o.durumUret("drive", "faz-uc", "k1");
    expect(o.durumSlug(d1)).toBe("faz-uc");
    expect(o.durumDogrula("drive", d1, "k1")).toBe(true);
    expect(o.durumDogrula("drive", d1, "k2")).toBe(false);
    expect(o.durumDogrula("ideasoft", d1, "k1")).toBe(false);
    expect(o.durumDogrula("drive", d1.slice(0, -2) + "xx", "k1")).toBe(false);
  });

  it("Ticimax: WSDL'den sırayla SOAP isteği kurar, ürünleri ve siparişleri okur, stok/fiyat gönderir", async () => {
    const kimlik = ticimax.kimlikSemasi.parse({ siteUrl: "www.ticimagaza.com/", uyeKodu: "ticimax-yetki-kodu" });
    expect(kimlik.siteUrl).toBe("https://www.ticimagaza.com");
    const g = cek.magazaAyarSemasi.parse({ ad: "Site", stokGonder: true, fiyatGonder: true, siparisAl: true, siparisBelgeTuru: "fatura" });
    magaza = await vt(async (tx) => {
      await cek.magazaKaydet(tx, { firmaId: A.firmaId, kullaniciId: A.kullaniciId, platform: "ticimax", siteUrl: ticimax.siteAdresi(kimlik), kimlik, ayarlar: {}, g }, null);
      return (await cek.magazaGetir(tx, "ticimax"))!;
    });
    const r = await cek.urunleriIceAktar(vt, magaza, ticimax, true);
    expect(r).toMatchObject({ eklenen: 2, toplam: 2 });
    const urunler = await vt((tx) => tx.select().from(s.urunler));
    expect(urunler.find((u) => u.stokKodu === "GOM-M")).toMatchObject({ ad: "Keten Gömlek", satisFiyatiKurus: 55000, barkod: "8690000000101" });
    // KDV hariç fiyatlı varyasyon KDV dahile çevrilir
    expect(urunler.find((u) => u.stokKodu === "GOM-L")?.satisFiyatiKurus).toBe(55000);

    // İstek: parametreler tempuri, filtre alanları veri sözleşmesi ad alanında ve WSDL sırasında
    const select = bul("UrunServis.svc", "POST")[0]!;
    expect(select.basliklar.SOAPAction).toBe('"http://tempuri.org/IServis/SelectUrun"');
    // (parametre öğesi tempuri ad alanında, üyeleri veri sözleşmesi ad alanında)
    expect(select.govde).toContain(`<SelectUrun xmlns="http://tempuri.org/"><UyeKodu>ticimax-yetki-kodu</UyeKodu><f><Aktif xmlns="${DC}">-1</Aktif><Firsat xmlns="${DC}">-1</Firsat>`);
    expect(select.govde.replaceAll(` xmlns="${DC}"`, "")).toContain("<f><Aktif>-1</Aktif><Firsat>-1</Firsat><Indirimli>-1</Indirimli><KategoriID>0</KategoriID><MarkaID>0</MarkaID><TedarikciID>0</TedarikciID><UrunKartiID>0</UrunKartiID><Vitrin>-1</Vitrin></f>");

    // Stok gönderimi: TemelNesne'den gelen ID önce, sonra Varyasyon alanları
    istekler.length = 0;
    await vt((tx) =>
      tx.update(s.urunler).set({ satisFiyatiKurus: 60000 }).where(eq(s.urunler.stokKodu, "GOM-L")),
    );
    const gonder = await cek.stokGonder(vt, { ...magaza, sonStokSenkron: null }, ticimax);
    expect(gonder.gonderilen).toBe(2);
    const stokIstegi = istekler.find((x) => x.basliklar.SOAPAction?.includes("StokAdediGuncelle"))!;
    expect(stokIstegi.govde).toMatch(new RegExp(`<urunler><Varyasyon xmlns="${DC.replace(/\./g, "\\.")}"><ID>10[12]</ID><StokAdedi>[24]</StokAdedi></Varyasyon>`));
    const fiyat = istekler.find((x) => x.basliklar.SOAPAction?.includes("VaryasyonGuncelle") && x.govde.includes(">102</ID>"))!;
    // GOM-L Ticimax'ta KDV hariç: 600 TL / 1,10
    const fiyatSade = fiyat.govde.replaceAll(` xmlns="${DC}"`, "");
    expect(fiyatSade).toContain("<varyasyon><ID>102</ID><KdvDahil>false</KdvDahil><KdvOrani>10</KdvOrani><ParaBirimiID>1</ParaBirimiID><SatisFiyati>545.45</SatisFiyati></varyasyon>");
    expect(fiyatSade).toContain("<ayar><SatisFiyatiGuncelle>true</SatisFiyatiGuncelle></ayar>");

    // Siparişler: onaylı olan alınır, ödeme bekleyen alınmaz; teslimat adresi saklanır
    const sp = await cek.siparisleriAl(vt, magaza, ticimax, { gecmisGun: 7 });
    expect(sp).toEqual({ alinan: 1, hatali: 0 });
    const [es] = await vt((tx) => tx.select().from(s.eticaretSiparisleri));
    expect(es).toMatchObject({ uzakNo: "TCM-5001", durum: "aktarildi", toplamKurus: 114400 });
    expect(es!.teslimat).toMatchObject({ ad: "Selin Arslan", telefon: "0532 111 22 33", il: "İstanbul", ilce: "Kadıköy" });
    const [b] = await vt((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, es!.belgeId!)));
    expect(b).toMatchObject({ tur: "fatura", durum: "onaylandi", genelToplamKurus: 114400 });
  });

  it("Ticimax yetki kodu yanlışsa anlaşılır hata", async () => {
    await expect(ticimax.urunSayfalari({ siteUrl: "https://www.ticimagaza.com", uyeKodu: "yanlis" }, {}).next()).rejects.toThrow(/yetki kodunu kabul etmedi/);
  });

  it("Kargo: Geliver'den en ucuz teklifle etiket alır, takip yolda olunca sipariş kargolandı olur", async () => {
    const geliver = (await import("@/modules/baglanti/servisler/geliver")).geliverServisi;
    const kimlik = geliver.kimlikSemasi.parse({ anahtar: "geliver-anahtari-1234567890", ortam: "test", tercih: "en_ucuz", kg: "1,5" });
    const t = await geliver.baglantiTesti(kimlik);
    expect(t.ayarlar).toEqual({ gondericiAdresId: "adr-1", gondericiAdi: "Depo" });
    await hesapBagla("geliver", kimlik as Record<string, string>, t.ayarlar);

    const kargo = await import("@/modules/kargo/servis");
    const [es] = await vt((tx) => tx.select().from(s.eticaretSiparisleri));
    const sonuc = await kargo.etiketAl(vt, [es!.id]);
    expect(sonuc[0]).toMatchObject({ ok: true });
    const olustur = JSON.parse(bul("/api/v1/shipments", "POST")[0]!.govde);
    expect(olustur).toMatchObject({
      test: true,
      senderAddressID: "adr-1",
      recipientAddress: { name: "Selin Arslan", phone: "+905321112233", cityName: "İstanbul", cityCode: "34", districtName: "Kadıköy", countryCode: "TR" },
      weight: "1.50",
      massUnit: "kg",
      order: { orderNumber: "TCM-5001", totalAmount: "1144.00" },
    });
    expect(JSON.parse(bul("/api/v1/transactions")[0]!.govde)).toEqual({ offerID: "of-mng" });
    const [g] = await vt((tx) => tx.select().from(s.eticaretSiparisleri).where(eq(s.eticaretSiparisleri.id, es!.id)));
    expect(g).toMatchObject({ kargoGonderiId: "shp-1", kargoFirmasi: "MNG Kargo", takipNo: "YK-777", kargoEtiketUrl: "https://cdn.geliver.io/etiket.pdf", kargoUcretKurus: 7990 });
    // İkinci kez etiket alınmaz
    expect((await kargo.etiketAl(vt, [es!.id]))[0]).toMatchObject({ ok: false, mesaj: expect.stringMatching(/zaten/) });

    // Takip: henüz yola çıkmadıysa durum değişmez
    expect(await kargo.takipleriGuncelle(vt, A.firmaId)).toEqual({ guncellenen: 1, kargolanan: 0 });
    geliverTakip = "TRANSIT";
    expect(await kargo.takipleriGuncelle(vt, A.firmaId)).toEqual({ guncellenen: 1, kargolanan: 1 });
    const [son] = await vt((tx) => tx.select().from(s.eticaretSiparisleri).where(eq(s.eticaretSiparisleri.id, es!.id)));
    expect(son).toMatchObject({ hazirlik: "kargolandi", kargoDurum: "TRANSIT", kargoFirmasi: "Yurtiçi Kargo" });
  });

  it("Kargo: pazaryeri siparişinin etiketi alınmaz, eksik adres anlaşılır hata verir", async () => {
    const kargo = await import("@/modules/kargo/servis");
    expect(kargo.PAZARYERI_KARGOSU.has("trendyol")).toBe(true);
    expect(() => kargo.aliciBilgisi({ ad: "X", telefon: "123", adres: "Bir sokak 5", il: "İzmir", ilce: "Konak" })).toThrow(/telefon/);
    expect(() => kargo.aliciBilgisi({ ad: "X", telefon: "05321112233", adres: "Bir sokak 5", il: "Atlantis", ilce: null })).toThrow(/ili okunamadı/);
    expect(kargo.aliciBilgisi({ ad: "X", telefon: "05321112233", adres: "Bir sokak 5", il: "Konak", ilce: "İzmir" })).toMatchObject({ ilAdi: "İzmir", ilKodu: "35", ilce: "Konak" });
    const { takipAdresi } = await import("@/lib/kargo-takip");
    expect(takipAdresi("Aras Kargo", "123")).toContain("araskargo");
  });

  it("Paraşüt: onaylı faturayı cari ve ürünle aktarır, tekrar göndermez", async () => {
    const ps = (await import("@/modules/baglanti/servisler/parasut")).parasutServisi;
    const kimlik = ps.kimlikSemasi.parse({ firmaNo: "123456", clientId: "ps-istemci-1", clientSecret: "ps-gizli-123", eposta: "Muhasebe@Faz.com", sifre: "parasut-sifre" });
    expect((await ps.baglantiTesti(kimlik)).bilgi).toContain("123456");
    await hesapBagla("parasut", kimlik as Record<string, string>);
    await expect(ps.baglantiTesti({ ...kimlik, sifre: "yanlis" })).rejects.toThrow(/şifresi hatalı/);

    const m = await import("@/modules/muhasebe/servis");
    const bugun = new Date().toISOString().slice(0, 10);
    expect(await vt((tx) => m.gecmisiKuyrugaEkle(tx, A.firmaId, "2026-01-01", bugun))).toBe(1);
    expect(await vt((tx) => m.gecmisiKuyrugaEkle(tx, A.firmaId, "2026-01-01", bugun))).toBe(0);
    istekler.length = 0;
    expect(await m.bekleyenleriAktar(vt)).toEqual({ aktarilan: 1, hatali: 0 });
    const cari = JSON.parse(bul("/contacts", "POST")[0]!.govde);
    expect(cari.data.attributes).toMatchObject({ name: "Selin Arslan", account_type: "customer", contact_type: "person", city: "İstanbul" });
    const fatura = JSON.parse(bul("/sales_invoices", "POST")[0]!.govde);
    expect(fatura.data.attributes).toMatchObject({ item_type: "invoice", currency: "TRL" });
    expect(fatura.data.relationships.contact.data).toEqual({ id: "cari-9", type: "contacts" });
    const satirlar = fatura.data.relationships.details.data as { attributes: { quantity: number; unit_price: number; vat_rate: number }; relationships?: unknown }[];
    expect(satirlar[0]!.attributes).toMatchObject({ quantity: 2, unit_price: 500, vat_rate: 10 });
    expect(satirlar[0]!.relationships).toEqual({ product: { data: { id: "urun-9", type: "products" } } });
    expect(satirlar.some((x) => (x.attributes as { description?: string }).description === "Kargo")).toBe(true);
    const [a] = await vt((tx) => m.sonAktarimlar(tx));
    expect(a).toMatchObject({ durum: "aktarildi", uzakId: "fatura-9" });
    istekler.length = 0;
    expect(await m.bekleyenleriAktar(vt)).toEqual({ aktarilan: 0, hatali: 0 });
    expect(bul("sales_invoices")).toHaveLength(0);
  });

  it("İdeasoft: süresi dolmuş belirteci yeniler ve yenisini şifreli saklar; ürün ve sipariş eşler", async () => {
    const kimlik: Record<string, string> = { ...ideasoft.kimlikSemasi.parse({ magaza: "https://magazam.myideasoft.com/", clientId: "ids-istemci", clientSecret: "ids-gizli" }), erisim: "eski", yenileme: "ids-yenile-1", bitis: "0" };
    expect(kimlik.magaza).toBe("magazam");
    // Form yeniden kaydedilirken belirteçler korunur, mağaza değişirse düşer
    expect(ideasoft.kimlikBirlestir!({ magaza: "magazam", clientId: "ids-istemci", clientSecret: "x" }, kimlik).yenileme).toBe("ids-yenile-1");
    expect(ideasoft.kimlikBirlestir!({ magaza: "baska", clientId: "ids-istemci", clientSecret: "x" }, kimlik).yenileme).toBeUndefined();
    const g = cek.magazaAyarSemasi.parse({ ad: "İdeasoft", stokGonder: true, fiyatGonder: true, siparisAl: true, siparisBelgeTuru: "siparis" });
    const m = await vt(async (tx) => {
      await cek.magazaKaydet(tx, { firmaId: A.firmaId, kullaniciId: A.kullaniciId, platform: "ideasoft", siteUrl: ideasoft.siteAdresi(kimlik), kimlik, ayarlar: {}, g }, null);
      return (await cek.magazaGetir(tx, "ideasoft"))!;
    });
    const r = await cek.urunleriIceAktar(vt, m, ideasoft, true);
    expect(r).toMatchObject({ eklenen: 1 });
    await cek.kimlikSakla(vt, m);
    const kayitli = await vt(async (tx) => cek.kimlikCoz((await cek.magazaGetir(tx, "ideasoft"))!));
    expect(kayitli).toMatchObject({ erisim: "ids-erisim-2", yenileme: "ids-yenile-2" });
    const [vazo] = await vt((tx) => tx.select().from(s.urunler).where(eq(s.urunler.stokKodu, "VAZO-1")));
    expect(vazo?.satisFiyatiKurus).toBe(36000); // 300 + %20

    const sayfa = await ideasoft.siparisSayfalari(kayitli, {}, new Date(Date.now() - 86_400_000)).next();
    const sp = (sayfa.value as import("@/modules/eticaret/kanal").OrtakSiparis[])[0]!;
    expect(sp).toMatchObject({ no: "IDS-900", alinir: true, toplamTl: 750, teslimat: { il: "Ankara", ilce: "Çankaya" } });
    expect(sp.satirlar[0]).toMatchObject({ sku: "VAZO-1", miktar: 2, toplamTl: 720, vergiTl: 120, kdvOrani: 20 });
  });

  it("Google Drive: yedeği klasöre yükler, kaydını tutar, 30'dan eski yedekleri siler", async () => {
    const y = await import("@/modules/yedek/servis");
    expect(y.driveYetkiAdresi("durum-1")).toContain("scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.file");
    const eposta = await y.driveBagla(vt, A, "g-kod");
    expect(eposta).toBe("yedek@firma.com");
    istekler.length = 0;
    const r = await y.yedekAl(vt, A.firmaId);
    expect(r.dosyaAdi).toMatch(/^faz-uc-yedek-\d{4}-\d{2}-\d{2}-\d{4}\.xlsx$/);
    const yukleme = bul("/upload/drive/v3/files", "POST")[0]!;
    expect(yukleme.basliklar["Content-Type"]).toMatch(/^multipart\/related; boundary=/);
    expect(yukleme.govde).toContain(`"parents":["klasor-1"]`);
    expect(yukleme.govde).toContain("PK"); // xlsx (zip) içeriği
    expect(bul("/drive/v3/files/eski-", "DELETE")).toHaveLength(2);
    const [kayit] = await vt((tx) => y.sonYedekler(tx));
    expect(kayit).toMatchObject({ durum: "basarili", uzakId: "dosya-1" });
    // Zamanlama: 20 saat dolmadan tekrar almaz; gündüz almaz
    expect(await y.gerekirseYedekAl(vt, A.firmaId, new Date(Date.now() + 3600_000))).toBe(false);
  });
});
