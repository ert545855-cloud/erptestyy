/**
 * Yapay zekâ asistanı (sahte Claude API ile): araç döngüsü, yetkiye göre araç süzme, günlük kota,
 * fiş okumasından taslak alış faturası; internetsiz POS satışının tekrar gönderimde çift yazılmaması.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type postgres from "postgres";
import { testDbVar, veritabaniniHazirla } from "../yardimci/veritabani";

process.env.ANTHROPIC_API_KEY = "sk-test-anahtar";
process.env.ANTHROPIC_BASE_URL = "https://claude.test";
process.env.AI_GUNLUK_LIMIT = "4";

const d = testDbVar ? describe : describe.skip;

type Istek = { model: string; tools?: { name: string }[]; tool_choice?: unknown; messages: { role: string; content: unknown }[]; system: string };
const istekler: Istek[] = [];
let yanitlar: unknown[] = [];
const json = (v: unknown, durum = 200) => new Response(JSON.stringify(v), { status: durum, headers: { "content-type": "application/json" } });

function sahte(url: string, init?: RequestInit): Response {
  const u = new URL(url);
  if (u.hostname !== "claude.test" || u.pathname !== "/v1/messages") return new Response("{}", { status: 404 });
  const h = (init?.headers ?? {}) as Record<string, string>;
  if (h["x-api-key"] !== "sk-test-anahtar" || h["anthropic-version"] !== "2023-06-01") return json({ error: { message: "invalid x-api-key" } }, 401);
  istekler.push(JSON.parse(String(init!.body)));
  const y = yanitlar.shift();
  return y ? json(y) : json({ error: { message: "yanıt yok" } }, 500);
}

d("Asistan ve internetsiz POS", () => {
  let ham: postgres.Sql;
  let A: { firmaId: string; kullaniciId: string };
  let db: typeof import("@/db");
  let s: typeof import("@/db/schema");
  let asistan: typeof import("@/modules/asistan/servis");
  let urunId = "";
  const vt = (<T,>(fn: (tx: import("@/db").Tx) => Promise<T>) => db.kiraciIslemi(A, fn)) as import("@/modules/asistan/servis").Vt;
  const kiraci = async (tx: import("@/db").Tx) => (await import("@/modules/kiraci/arka-plan")).arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId);

  beforeAll(async () => {
    ham = await veritabaniniHazirla();
    db = await import("@/db");
    s = await import("@/db/schema");
    asistan = await import("@/modules/asistan/servis");
    const kayit = await import("@/modules/kayit/servis");
    A = await kayit.firmaKur(
      { telefon: "05321234567", sifre: "Sifre1234", kvkk: true, kosullar: true, firmaAdi: "Asistan A", altAlanAdi: "asistan-a", adSoyad: "Ali Yılmaz", eposta: "ali@aa.com" },
      { ip: null },
    );
    const stok = await import("@/modules/stok/servis");
    const { urunSemasi, stokHareketSemasi } = await import("@/modules/stok/sema");
    await vt(async (tx) => {
      const k = await kiraci(tx);
      const t = await stok.tanimlar(tx);
      urunId = await stok.urunKaydet(tx, k, urunSemasi.parse({ ad: "Çay 1 kg", stokKodu: "CAY-1", birimId: t.birimler[0]!.id, kdvOraniId: t.kdvOranlari.find((x) => x.oran === 1)!.id, alisFiyati: 200, satisFiyati: 300, kdvDahil: true, kritikStok: 5 }));
      await stok.stokHareketiEkle(tx, k, stokHareketSemasi.parse({ urunId, depoId: await stok.varsayilanDepo(tx), tip: "giris", miktar: "3" }));
    });
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL, init?: RequestInit) => sahte(String(url), init)));
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await ham?.end();
  });

  it("araç çağrısını yürütür, sonucu modele geri verir ve yanıtı döndürür; yetkisiz modülün aracı gönderilmez", async () => {
    yanitlar = [
      { content: [{ type: "text", text: "Bakıyorum." }, { type: "tool_use", id: "t1", name: "stok_durumu", input: { arama: "çay" } }], stop_reason: "tool_use", usage: { input_tokens: 100, output_tokens: 20 } },
      { content: [{ type: "text", text: "**Çay 1 kg** stoğu 3 adet; kritik seviye 5'in altında." }], stop_reason: "end_turn", usage: { input_tokens: 150, output_tokens: 30 } },
    ];
    const r = await asistan.asistanSor(vt, { firmaId: A.firmaId, firmaAdi: "Asistan A", izinliModuller: new Set(["stok", "raporlar"]) }, [], "Çay stoğum ne durumda?");
    expect(r.yanit).toMatch(/3 adet/);
    expect(istekler).toHaveLength(2);
    const araclar = istekler[0]!.tools!.map((t) => t.name);
    expect(araclar).toContain("stok_durumu");
    expect(araclar).toContain("satis_ozeti");
    expect(araclar).not.toContain("cari_ara");
    expect(araclar).not.toContain("belge_ara");
    expect(istekler[0]!.system).toMatch(/Asistan A/);
    // İkinci istekte araç sonucu: ürün ve stok miktarı
    const sonuc = istekler[1]!.messages.at(-1)!.content as { type: string; tool_use_id: string; content: string }[];
    expect(sonuc[0]).toMatchObject({ type: "tool_result", tool_use_id: "t1" });
    expect(JSON.parse(sonuc[0]!.content)[0]).toMatchObject({ ad: "Çay 1 kg", stok: 3, kritik: 5, satisFiyatiTl: 300 });
    // Geçmiş yalnız metin olarak döner
    expect(r.mesajlar.every((m) => typeof m.content === "string")).toBe(true);
    expect(r.mesajlar.at(-1)).toMatchObject({ role: "assistant" });
    const [kul] = await vt((tx) => tx.select().from(s.aiKullanim));
    expect(kul).toMatchObject({ istek: 1, girdiToken: 250, ciktiToken: 50 });
  });

  it("bilinmeyen araç ve hatalı girdi modele hata olarak döner", async () => {
    istekler.length = 0;
    yanitlar = [
      {
        content: [
          { type: "tool_use", id: "a", name: "cari_ara", input: { arama: "x" } },
          { type: "tool_use", id: "b", name: "satis_ozeti", input: { baslangic: "dün", bitis: "bugün", gruplama: "urun" } },
        ],
        stop_reason: "tool_use",
      },
      { content: [{ type: "text", text: "Bu konuda yetkiniz yok." }], stop_reason: "end_turn" },
    ];
    await asistan.asistanSor(vt, { firmaId: A.firmaId, firmaAdi: "Asistan A", izinliModuller: new Set(["raporlar"]) }, [], "Ahmet'in borcu?");
    const sonuc = istekler[1]!.messages.at(-1)!.content as { is_error?: boolean; content: string }[];
    expect(sonuc.map((x) => x.is_error)).toEqual([true, true]);
  });

  it("fiş okumasından taslak alış faturası: tedarikçi açılır, ürün eşlenir, KDV en yakın orana yuvarlanır", async () => {
    istekler.length = 0;
    yanitlar = [
      {
        content: [
          {
            type: "tool_use",
            id: "f",
            name: "fatura_bilgisi",
            input: {
              saticiUnvan: "Doğu Toptan Gıda Ltd.",
              saticiVergiNo: "1234567890",
              belgeNo: "A-77",
              tarih: "2099-01-01",
              kdvDahilFiyat: true,
              satirlar: [
                { aciklama: "Çay 1 kg", miktar: 10, birimFiyat: 202, kdvOrani: 1 },
                { aciklama: "Poşet", miktar: 100, birimFiyat: 0.5, kdvOrani: 18 },
              ],
              genelToplam: 2070,
            },
          },
        ],
        stop_reason: "tool_use",
      },
    ];
    const r = await vt(async (tx) => kiraci(tx)).then((k) => asistan.fistenAlisTaslagi(vt, k, { bayt: Buffer.from("sahte-resim"), tur: "image/jpeg" }));
    expect(r).toMatchObject({ eslesen: 1, satir: 2 });
    expect(istekler[0]!.tool_choice).toEqual({ type: "tool", name: "fatura_bilgisi" });
    expect((istekler[0]!.messages[0]!.content as { type: string }[])[0]!.type).toBe("image");
    const [b] = await vt((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, r.belgeId)));
    expect(b).toMatchObject({ tur: "fatura", yon: "alis", durum: "taslak" });
    expect(b!.tarih).not.toBe("2099-01-01"); // gelecek tarih bugüne çekilir
    expect(b!.notlar).toMatch(/A-77/);
    const [c] = await vt((tx) => tx.select().from(s.cariler).where(eq(s.cariler.id, b!.cariId!)));
    expect(c).toMatchObject({ unvan: "Doğu Toptan Gıda Ltd.", vergiNo: "1234567890", tip: "tedarikci" });
    const satirlar = await vt((tx) => tx.select().from(s.belgeSatirlari).where(eq(s.belgeSatirlari.belgeId, r.belgeId)));
    const cay = satirlar.find((x) => x.aciklama === "Çay 1 kg")!;
    expect(cay.urunId).toBe(urunId);
    expect(satirlar.find((x) => x.aciklama === "Poşet")).toMatchObject({ urunId: null, kdvOrani: 20 });

    // Aynı VKN ile ikinci fişte yeni cari açılmaz
    const k = await vt((tx) => kiraci(tx));
    await vt((tx) => asistan.okunandanTaslak(tx, k, { saticiUnvan: "DOĞU TOPTAN", saticiVergiNo: "1234567890", belgeNo: "", tarih: "", kdvDahilFiyat: true, satirlar: [{ aciklama: "CAY-1", miktar: 1, birimFiyat: 200, kdvOrani: 1 }] }));
    const ced = await vt((tx) => tx.select().from(s.cariler).where(eq(s.cariler.vergiNo, "1234567890")));
    expect(ced).toHaveLength(1);
  });

  it("günlük kota aşılınca reddeder", async () => {
    yanitlar = [{ content: [{ type: "text", text: "Tamam" }], stop_reason: "end_turn" }];
    await asistan.asistanSor(vt, { firmaId: A.firmaId, firmaAdi: "Asistan A", izinliModuller: new Set() }, [], "Merhaba"); // 4. istek
    await expect(asistan.asistanSor(vt, { firmaId: A.firmaId, firmaAdi: "Asistan A", izinliModuller: new Set() }, [], "Tekrar")).rejects.toThrow(/sınır/);
  });

  it("internetsiz POS: aynı istemci anahtarıyla ikinci gönderim yeni satış yazmaz, satış zamanı korunur", async () => {
    const satis = await import("@/modules/satis/servis");
    const { posSemasi } = await import("@/modules/satis/sema");
    const stok = await import("@/modules/stok/servis");
    const anahtar = "6f1d7a3e-6b0c-4c55-9a3d-2f4e7d1b9c01";
    const dun = new Date(Date.now() - 86_400_000);
    const r = await vt(async (tx) => {
      const k = await kiraci(tx);
      const [kasa] = await tx.select({ id: s.kasaHesaplari.id }).from(s.kasaHesaplari).limit(1);
      const g = posSemasi.parse({ depoId: await stok.varsayilanDepo(tx), kasaHesapId: kasa!.id, odemeYontemi: "nakit", sepet: [{ urunId, miktar: "1", fiyatKurus: 30000 }], istemciAnahtari: anahtar, satisZamani: dun.toISOString() });
      const ilk = await satis.posSatis(tx, k, g);
      const ikinci = await satis.posSatis(tx, k, g);
      return { ilk, ikinci };
    });
    expect(r.ikinci).toMatchObject({ belgeId: r.ilk.belgeId, tekrar: true });
    const liste = await vt((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.istemciAnahtari, anahtar)));
    expect(liste).toHaveLength(1);
    expect(liste[0]!.tarih).toBe(dun.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }));
    const katalog = await vt((tx) => satis.posKatalogu(tx));
    expect(katalog.find((x) => x.id === urunId)).toMatchObject({ ad: "Çay 1 kg", satisFiyatiKurus: 30000 });
  });
});
