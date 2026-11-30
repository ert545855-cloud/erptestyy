/**
 * SMS (Netgsm), WhatsApp (Cloud API) ve e-Fatura/e-Arşiv (Nilvera) — sahte servislerle uçtan uca:
 * bağlantı, kuyruk ve yeniden deneme, otomatik kanal seçimi, mükellef sorgusuna göre e-Fatura/e-Arşiv,
 * fatura modeli tutarları, tekrar gönderim engeli ve kiracı izolasyonu.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type postgres from "postgres";
import { testDbVar, veritabaniniHazirla } from "../yardimci/veritabani";

const d = testDbVar ? describe : describe.skip;

const istekler: { url: string; govde: unknown; basliklar: Record<string, string> }[] = [];
let netgsmKod = "00";
const json = (v: unknown, durum = 200) => new Response(JSON.stringify(v), { status: durum, headers: { "content-type": "application/json" } });

function sahte(url: string, init?: RequestInit): Response {
  const u = new URL(url);
  const h = (init?.headers ?? {}) as Record<string, string>;
  const govde = init?.body ? JSON.parse(String(init.body)) : null;
  istekler.push({ url, govde, basliklar: h });
  if (u.hostname === "api.netgsm.com.tr") {
    if (h.Authorization !== `Basic ${Buffer.from("8501112233:gizli123").toString("base64")}`) return json({ code: "30" });
    if (u.pathname === "/sms/rest/v2/msgheader") return json({ code: "00", msgheaders: ["ORNEKFIRMA"] });
    if (u.pathname === "/sms/rest/v2/send") return json(netgsmKod === "00" ? { code: "00", jobid: "J1" } : { code: netgsmKod });
  }
  if (u.hostname === "graph.facebook.com") {
    if (h.Authorization !== `Bearer ${"EAA" + "x".repeat(30)}`) return json({ error: { message: "Invalid OAuth access token" } }, 401);
    if (init?.method === "POST") return json({ messages: [{ id: "wamid.1" }] });
    return json({ display_phone_number: "+90 212 000 00 00", verified_name: "Örnek Ticaret", quality_rating: "GREEN" });
  }
  if (u.hostname === "apitest.nilvera.com") {
    if (h.Authorization !== `Bearer ${"n".repeat(40)}`) return new Response("", { status: 401 });
    if (u.pathname === "/general/Company") return json({ Name: "Örnek Ticaret", TaxNumber: "1234567890" });
    if (u.pathname.startsWith("/general/GlobalCompany/Check/TaxNumber/")) {
      const vkn = u.pathname.split("/").pop();
      return vkn === "9876543217" ? json([{ TaxNumber: vkn, Title: "Kurumsal A.Ş.", Name: "urn:mail:defaultpk@kurumsal.com", Type: "PK", DocumentType: "Invoice" }]) : new Response("", { status: 404 });
    }
    if (u.pathname === "/earchive/Send/Model") return json({ UUID: govde.ArchiveInvoice.InvoiceInfo.UUID, InvoiceNumber: "EAR2026000000001" });
    if (u.pathname === "/einvoice/Send/Model") return json({ UUID: govde.EInvoice.InvoiceInfo.UUID, InvoiceNumber: "EFT2026000000001" });
  }
  return new Response("{}", { status: 404 });
}

d("SMS, WhatsApp ve e-belge", () => {
  let ham: postgres.Sql;
  let A: { firmaId: string; kullaniciId: string };
  let B: { firmaId: string; kullaniciId: string };
  let db: typeof import("@/db");
  let s: typeof import("@/db/schema");
  let bag: typeof import("@/modules/baglanti/servis");
  let servisler: typeof import("@/modules/baglanti/servisler");
  let mesaj: typeof import("@/modules/mesaj/servis");
  let ebelge: typeof import("@/modules/ebelge/servis");
  const vt = (f: { firmaId: string; kullaniciId: string }) => (<T,>(fn: (tx: import("@/db").Tx) => Promise<T>) => db.kiraciIslemi(f, fn)) as import("@/modules/baglanti/servis").Vt;

  async function bagla(firma: typeof A, tur: string, eklenti: string, ham: Record<string, string>) {
    const servis = servisler.servisHaritasi.get(tur)!;
    const kimlik = servis.kimlikSemasi.parse(ham);
    const t = await servis.baglantiTesti(kimlik);
    await db.sistemIslemi((tx) => tx.insert(s.firmaEklentileri).values({ firmaId: firma.firmaId, eklentiKod: eklenti }).onConflictDoNothing());
    await vt(firma)(async (tx) => bag.hesapKaydet(tx, { firmaId: firma.firmaId, kullaniciId: firma.kullaniciId, tur, kimlik, ayarlar: t.ayarlar }, await bag.hesapGetir(tx, tur)));
    return t;
  }

  beforeAll(async () => {
    ham = await veritabaniniHazirla();
    db = await import("@/db");
    s = await import("@/db/schema");
    bag = await import("@/modules/baglanti/servis");
    servisler = await import("@/modules/baglanti/servisler");
    mesaj = await import("@/modules/mesaj/servis");
    ebelge = await import("@/modules/ebelge/servis");
    const kayit = await import("@/modules/kayit/servis");
    const ortak = { telefon: "05321234567", sifre: "Sifre1234", kvkk: true as const, kosullar: true as const };
    A = await kayit.firmaKur({ ...ortak, firmaAdi: "İletişim A", altAlanAdi: "iletisim-a", adSoyad: "Ali Yılmaz", eposta: "ali@ia.com" }, { ip: null });
    B = await kayit.firmaKur({ ...ortak, firmaAdi: "İletişim B", altAlanAdi: "iletisim-b", adSoyad: "Bora Kaya", eposta: "bora@ib.com" }, { ip: null });
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL, init?: RequestInit) => sahte(String(url), init)));
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await ham?.end();
  });

  it("telefonları Türkiye cep biçimine getirir", async () => {
    const { cepTelefonu } = await import("@/modules/baglanti/tanim");
    expect(cepTelefonu("0532 123 45 67")).toBe("5321234567");
    expect(cepTelefonu("+90 (532) 123-4567")).toBe("5321234567");
    expect(cepTelefonu("905321234567")).toBe("5321234567");
    expect(cepTelefonu("0212 123 45 67")).toBeNull();
  });

  it("Netgsm: yanlış şifre ve tanımsız başlık reddedilir; SMS kuyruktan gönderilir, hata yeniden denenir", async () => {
    const netgsm = servisler.servisHaritasi.get("netgsm")!;
    await expect(netgsm.baglantiTesti({ kullanici: "8501112233", sifre: "yanlis", baslik: "ORNEKFIRMA" })).rejects.toThrow(/şifre/);
    await expect(netgsm.baglantiTesti({ kullanici: "8501112233", sifre: "gizli123", baslik: "BASKA" })).rejects.toThrow(/ORNEKFIRMA/);
    await bagla(A, "netgsm", "sms", { kullanici: "8501112233", sifre: "gizli123", baslik: "ORNEKFIRMA" });

    // Kanal yokken (B) kuyruğa yazılmaz
    expect(await vt(B)((tx) => mesaj.mesajKuyrugaEkle(tx, { firmaId: B.firmaId, kanal: "otomatik", alici: "05321234567", metin: "x" }))).toBeNull();
    // Geçersiz telefon
    expect(await vt(A)((tx) => mesaj.mesajKuyrugaEkle(tx, { firmaId: A.firmaId, kanal: "otomatik", alici: "0212 000", metin: "x" }))).toBeNull();

    netgsmKod = "60";
    const id = await vt(A)((tx) => mesaj.mesajKuyrugaEkle(tx, { firmaId: A.firmaId, kanal: "otomatik", alici: "0532 123 45 67", metin: "Siparişiniz kargoda", kaynak: "kargo" }));
    expect(await mesaj.bekleyenleriGonder(vt(A))).toEqual({ gonderilen: 0, hatali: 1 });
    let [m] = await vt(A)((tx) => tx.select().from(s.mesajlar).where(eq(s.mesajlar.id, id!)));
    expect(m).toMatchObject({ kanal: "sms", durum: "beklemede", denemeSayisi: 1 });
    expect(m!.hata).toMatch(/kredi/);
    const [h] = await vt(A)((tx) => tx.select().from(s.entegrasyonHesaplari));
    expect(h!.sonHata).toMatch(/kredi/);

    netgsmKod = "00";
    await vt(A)((tx) => tx.update(s.mesajlar).set({ sonrakiDeneme: new Date(0) }).where(eq(s.mesajlar.id, id!)));
    expect(await mesaj.bekleyenleriGonder(vt(A))).toEqual({ gonderilen: 1, hatali: 0 });
    [m] = await vt(A)((tx) => tx.select().from(s.mesajlar).where(eq(s.mesajlar.id, id!)));
    expect(m).toMatchObject({ durum: "gonderildi", saglayiciId: "J1" });
    const gonderim = istekler.filter((x) => x.url.endsWith("/sms/rest/v2/send")).at(-1)!;
    expect(gonderim.govde).toMatchObject({ msgheader: "ORNEKFIRMA", encoding: "TR", iysfilter: "0", messages: [{ no: "5321234567", msg: "Siparişiniz kargoda" }] });
    // B, A'nın mesajlarını görmez
    expect(await vt(B)((tx) => tx.select().from(s.mesajlar))).toHaveLength(0);
  });

  it("WhatsApp bağlıyken otomatik kanal WhatsApp'tır; şablon parametresi satır sonu içermez", async () => {
    await bagla(A, "whatsapp", "whatsapp", { telefonId: "1234567890", anahtar: "EAA" + "x".repeat(30), sablon: "bilgilendirme", dil: "tr" });
    expect(await vt(A)((tx) => mesaj.mesajKanallari(tx))).toEqual(["whatsapp", "sms"]);
    const r = await mesaj.hemenGonder(vt(A), { firmaId: A.firmaId, kanal: "otomatik", alici: "05321234567", metin: "Merhaba\nÖdemeniz için:\thttps://x" });
    expect(r).toMatchObject({ kanal: "whatsapp", durum: "gonderildi", saglayiciId: "wamid.1" });
    const g = istekler.filter((x) => x.url.includes("graph.facebook.com") && x.url.endsWith("/messages")).at(-1)!;
    expect(g.govde).toMatchObject({ to: "905321234567", type: "template", template: { name: "bilgilendirme", language: { code: "tr" } } });
    const metin = (g.govde as { template: { components: { parameters: { text: string }[] }[] } }).template.components[0]!.parameters[0]!.text;
    expect(metin).not.toMatch(/[\n\t]/);
  });

  it("Nilvera: mükellef alıcıya e-Fatura, diğerine e-Arşiv; tutarlar ve tekrar gönderim engeli", async () => {
    await expect(bagla(A, "nilvera", "efatura", { ortam: "test", anahtar: "yanlis".padEnd(40, "y"), earsivSeri: "", efaturaSeri: "", il: "İstanbul", ilce: "Kadıköy" })).rejects.toThrow(/anahtar/);
    await bagla(A, "nilvera", "efatura", { ortam: "test", anahtar: "n".repeat(40), earsivSeri: "ear", efaturaSeri: "", il: "İstanbul", ilce: "Kadıköy" });
    const { arkaPlanKiracisi } = await import("@/modules/kiraci/arka-plan");
    const { cariKaydet } = await import("@/modules/cari/servis");
    const { cariSemasi } = await import("@/modules/cari/sema");
    const satis = await import("@/modules/satis/servis");
    const { belgeSemasi } = await import("@/modules/satis/sema");
    await db.sistemIslemi((tx) => tx.update(s.firmalar).set({ vergiNo: "1234567890", vergiDairesi: "Kadıköy", adres: "Moda Cd. 1" }).where(eq(s.firmalar.id, A.firmaId)));

    const fatura = (cariId: string, kdv = 20) =>
      vt(A)(async (tx) => {
        const k = await arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId);
        const id = await satis.belgeKaydet(
          tx,
          k,
          belgeSemasi.parse({
            tur: "fatura",
            yon: "satis",
            cariId,
            depoId: "",
            tarih: new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10),
            kdvDahilFiyat: false,
            satirlar: [
              { aciklama: "Danışmanlık", miktar: "2", birim: "SAAT", birimFiyat: 500, iskontoYuzde: 10, kdvOrani: kdv },
              { aciklama: "Kupa", miktar: "3", birim: "ADET", birimFiyat: 100, iskontoYuzde: 0, kdvOrani: kdv },
            ],
          }),
        );
        await satis.belgeOnayla(tx, k, id);
        return id;
      });
    const kurumsal = await vt(A)(async (tx) => cariKaydet(tx, await arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId), cariSemasi.parse({ tip: "musteri", unvan: "Kurumsal A.Ş.", vergiNo: "9876543217", il: "Ankara" })));
    const bireysel = await vt(A)(async (tx) => cariKaydet(tx, await arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId), cariSemasi.parse({ tip: "musteri", unvan: "Ayşe Demir" })));

    const f1 = await fatura(kurumsal);
    const r1 = await ebelge.ebelgeGonder(vt(A), A, f1);
    expect(r1).toMatchObject({ tur: "efatura", belgeNo: "EFT2026000000001" });
    const ef = istekler.filter((x) => x.url.endsWith("/einvoice/Send/Model")).at(-1)!.govde as { EInvoice: Record<string, Record<string, unknown> & { InvoiceLines?: unknown }>; CustomerAlias: string };
    expect(ef.CustomerAlias).toBe("urn:mail:defaultpk@kurumsal.com");
    expect(ef.EInvoice.InvoiceInfo).toMatchObject({ InvoiceType: "SATIS", InvoiceProfile: "TEMELFATURA", LineExtensionAmount: 1300, GeneralAllowanceTotal: 100, KdvTotal: 240, GeneralKDV20Total: 240, PayableAmount: 1440 });
    expect(ef.EInvoice.CustomerInfo).toMatchObject({ TaxNumber: "9876543217", Name: "Kurumsal A.Ş.", City: "Ankara" });
    expect(ef.EInvoice.CompanyInfo).toMatchObject({ TaxNumber: "1234567890", City: "İstanbul", District: "Kadıköy" });
    expect((ef.EInvoice as unknown as { InvoiceLines: unknown[] }).InvoiceLines[0]).toMatchObject({ Name: "Danışmanlık", Quantity: 2, UnitType: "HUR", Price: 500, AllowanceTotal: 100, KDVPercent: 20, KDVTotal: 180 });
    await expect(ebelge.ebelgeGonder(vt(A), A, f1)).rejects.toThrow(/zaten/);

    const f2 = await fatura(bireysel);
    const r2 = await ebelge.ebelgeGonder(vt(A), A, f2);
    expect(r2).toMatchObject({ tur: "earsiv", belgeNo: "EAR2026000000001" });
    const ea = istekler.filter((x) => x.url.endsWith("/earchive/Send/Model")).at(-1)!.govde as { ArchiveInvoice: Record<string, Record<string, unknown>> };
    expect(ea.ArchiveInvoice.InvoiceInfo).toMatchObject({ InvoiceSerieOrNumber: "EAR", SalesPlatform: "NORMAL", SendType: "ELEKTRONIK" });
    expect(ea.ArchiveInvoice.CustomerInfo).toMatchObject({ TaxNumber: "11111111111", Name: "Ayşe Demir" });

    // KDV %0 satırlı fatura gönderilmez, hata kaydedilir
    const f3 = await fatura(bireysel, 0);
    await expect(ebelge.ebelgeGonder(vt(A), A, f3)).rejects.toThrow(/istisna/);
    expect(await vt(A)((tx) => ebelge.ebelgeDurumu(tx, f3))).toMatchObject({ durum: "hata" });

    // B'nin e-belge bağlantısı yok ve A'nın belgelerini göremez
    await expect(ebelge.ebelgeGonder(vt(B), B, f2)).rejects.toThrow(/bağlantısı yok/);
    expect(await vt(B)((tx) => tx.select().from(s.eBelgeler))).toHaveLength(0);
  });
});
