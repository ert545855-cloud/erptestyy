/**
 * Mali müşavir (ay sonu paketi, KDV özeti, kullanıcı limiti) ve bayi portalı (bağlantı, iskontolu katalog,
 * sipariş, bağlantı yenileme) — kiracı izolasyonuyla birlikte.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type postgres from "postgres";
import { testDbVar, veritabaniniHazirla } from "../yardimci/veritabani";

const d = testDbVar ? describe : describe.skip;

d("müşavir ve bayi portalları", () => {
  let ham: postgres.Sql;
  let A: { firmaId: string; kullaniciId: string };
  let B: { firmaId: string; kullaniciId: string };
  let db: typeof import("@/db");
  let s: typeof import("@/db/schema");
  const vt = (f: { firmaId: string; kullaniciId: string }) => <T,>(fn: (tx: import("@/db").Tx) => Promise<T>) => db.kiraciIslemi(f, fn);
  let musteri: string;
  let urunId: string;

  beforeAll(async () => {
    ham = await veritabaniniHazirla();
    db = await import("@/db");
    s = await import("@/db/schema");
    const kayit = await import("@/modules/kayit/servis");
    const ortak = { telefon: "05321234567", sifre: "Sifre1234", kvkk: true as const, kosullar: true as const };
    A = await kayit.firmaKur({ ...ortak, firmaAdi: "Portal A", altAlanAdi: "portal-a", adSoyad: "Ali Yılmaz", eposta: "ali@pa.com" }, { ip: null });
    B = await kayit.firmaKur({ ...ortak, firmaAdi: "Portal B", altAlanAdi: "portal-b", adSoyad: "Bora Kaya", eposta: "bora@pb.com" }, { ip: null });

    const { arkaPlanKiracisi } = await import("@/modules/kiraci/arka-plan");
    const { cariKaydet } = await import("@/modules/cari/servis");
    const { cariSemasi } = await import("@/modules/cari/sema");
    const stok = await import("@/modules/stok/servis");
    const { urunSemasi, stokHareketSemasi } = await import("@/modules/stok/sema");
    const satis = await import("@/modules/satis/servis");
    const { belgeSemasi } = await import("@/modules/satis/sema");
    await vt(A)(async (tx) => {
      const k = await arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId);
      const t = await stok.tanimlar(tx);
      const kdv20 = t.kdvOranlari.find((x) => x.oran === 20)!;
      const kdv10 = t.kdvOranlari.find((x) => x.oran === 10)!;
      musteri = await cariKaydet(tx, k, cariSemasi.parse({ tip: "musteri", unvan: "Bayi Market", telefon: "05331112233" }));
      const tedarikci = await cariKaydet(tx, k, cariSemasi.parse({ tip: "tedarikci", unvan: "Toptancı" }));
      // KDV dahil 120 TL → net 100 TL
      urunId = await stok.urunKaydet(tx, k, urunSemasi.parse({ ad: "Deterjan", stokKodu: "DET-1", birimId: t.birimler[0]!.id, kdvOraniId: kdv20.id, alisFiyati: 60, satisFiyati: 120, kdvDahil: true, kritikStok: 0 }));
      await stok.stokHareketiEkle(tx, k, stokHareketSemasi.parse({ urunId, depoId: await stok.varsayilanDepo(tx), tip: "giris", miktar: "50" }));
      const fatura = async (yon: "satis" | "alis", cariId: string, fiyat: number, kdv: number) => {
        const id = await satis.belgeKaydet(
          tx,
          k,
          belgeSemasi.parse({ tur: "fatura", yon, cariId, depoId: "", tarih: "2026-10-15", kdvDahilFiyat: false, satirlar: [{ aciklama: "Kalem", miktar: "1", birim: "ADET", birimFiyat: fiyat, iskontoYuzde: 0, kdvOrani: kdv }] }),
        );
        await satis.belgeOnayla(tx, k, id);
      };
      await fatura("satis", musteri, 1000, 20);
      await fatura("satis", musteri, 500, 10);
      await fatura("alis", tedarikci, 400, 20);
      void kdv10;
    });
  });

  afterAll(async () => {
    await ham?.end();
  });

  it("KDV özeti oran bazında; ay sonu paketi tüm sayfaları içerir ve Excel'e yazılır", async () => {
    const ay = await import("@/modules/raporlar/ay-sonu");
    expect(ay.ayAraligi("2026-02")).toEqual({ baslangic: "2026-02-01", bitis: "2026-02-28" });
    expect(() => ay.ayAraligi("2026-13")).toThrow();
    const kdv = await vt(A)((tx) => ay.kdvOzeti(tx, "2026-10"));
    expect(kdv.satis).toEqual([
      { oran: 10, matrahKurus: 50_000, kdvKurus: 5_000, belge: 1 },
      { oran: 20, matrahKurus: 100_000, kdvKurus: 20_000, belge: 1 },
    ]);
    expect(kdv).toMatchObject({ hesaplanan: 25_000, indirilecek: 8_000, fark: 17_000 });
    expect((await vt(A)((tx) => ay.kdvOzeti(tx, "2026-09"))).hesaplanan).toBe(0);
    // B, A'nın faturalarını görmez
    expect((await vt(B)((tx) => ay.kdvOzeti(tx, "2026-10"))).hesaplanan).toBe(0);

    const sayfalar = await vt(A)((tx) => ay.aySonuPaketi(tx, "2026-10"));
    expect(sayfalar.map((x) => x.baslik)).toEqual(["KDV özeti", "Satış faturaları", "Alış faturaları", "Tahsilat ve ödemeler", "Kasa ve banka", "Cari bakiyeler", "Pazaryeri kesintileri", "Stok değeri"]);
    expect(sayfalar[1]!.satirlar).toHaveLength(2);
    expect(sayfalar[5]!.satirlar.find((x) => x.unvan === "Bayi Market")).toMatchObject({ bakiye: "175000" });
    const { cokluTabloExcel } = await import("@/lib/excel");
    const dosya = await cokluTabloExcel(sayfalar);
    expect(dosya.subarray(0, 2).toString()).toBe("PK");
  });

  it("mali müşavir daveti kullanıcı limitine sayılmaz", async () => {
    const ayarlar = await import("@/modules/ayarlar/servis");
    const { arkaPlanKiracisi } = await import("@/modules/kiraci/arka-plan");
    await vt(A)(async (tx) => {
      const k = await arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId);
      const sinirli = { ...k, kullanici: { ...k.kullanici, ad: "Ali" }, paket: { ...k.paket, kullaniciLimiti: 1 } };
      const [muhasebe] = await tx.select({ id: s.roller.id }).from(s.roller).where(eq(s.roller.kod, "muhasebe"));
      const [personel] = await tx.select({ id: s.roller.id }).from(s.roller).where(eq(s.roller.kod, "personel"));
      await ayarlar.kullaniciDavetEt(tx, sinirli as never, { eposta: "musavir@mm.com", rolId: muhasebe!.id }, (t) => `x/${t}`);
      await expect(ayarlar.kullaniciDavetEt(tx, sinirli as never, { eposta: "kasiyer@pa.com", rolId: personel!.id }, (t) => `x/${t}`)).rejects.toThrow(/limit/);
    });
  });

  it("bayi portalı: iskontolu katalog, en az tutar, taslak sipariş, bağlantı yenileme ve izolasyon", async () => {
    const bayi = await import("@/modules/bayi/servis");
    const id = await vt(A)((tx) => bayi.bayiKaydet(tx, { firmaId: A.firmaId, kullaniciId: A.kullaniciId, cariId: musteri, iskontoYuzde: 15, minSiparisKurus: 50_000, stokGizle: true, aktif: true }));
    const [b] = await vt(A)((tx) => tx.select().from(s.bayiler).where(eq(s.bayiler.id, id)));
    const url = bayi.bayiAdresi(b!);
    const anahtar = url.split("/").pop()!;
    // Bağlantıdan bayi bulunur, anahtar düz saklanmaz
    const [bulunan] = await db.sistemIslemi((tx) => tx.select().from(s.bayiler).where(eq(s.bayiler.anahtarOzeti, bayi.bayiAnahtarOzeti(anahtar))));
    expect(bulunan!.id).toBe(id);
    expect(JSON.stringify(bulunan)).not.toContain(anahtar);

    const katalog = await vt(A)((tx) => bayi.bayiKatalogu(tx, b!));
    const det = katalog.urunler.find((u) => u.stokKodu === "DET-1")!;
    expect(det).toMatchObject({ listeKurus: 10_000, netKurus: 8_500, kdvOrani: 20, stok: null, durum: "var" });

    // 4 adet × 85 TL × 1,20 = 408 TL < 500 TL
    await expect(vt(A)((tx) => bayi.bayiSiparisVer(tx, b!, [{ urunId, miktar: 4 }], null))).rejects.toThrow(/En az sipariş/);
    const r = await vt(A)((tx) => bayi.bayiSiparisVer(tx, b!, [{ urunId, miktar: 5 }], "Arka kapıdan teslim")); // 510 TL
    expect(r.toplamKurus).toBe(51_000);
    const [belge] = await vt(A)((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, r.id)));
    expect(belge).toMatchObject({ tur: "siparis", yon: "satis", durum: "taslak", cariId: musteri, araToplamKurus: 50_000, iskontoKurus: 7_500 });
    expect(belge!.notlar).toContain("Arka kapıdan teslim");

    const ozet = await vt(A)((tx) => bayi.bayiOzeti(tx, b!));
    expect(ozet.bakiyeKurus).toBe(175_000);
    expect(ozet.siparisler.some((x) => x.id === r.id)).toBe(true);

    // Yenilenen bağlantıda eski anahtar artık bulunmaz
    await vt(A)((tx) => bayi.bayiAnahtarYenile(tx, id));
    const [eski] = await db.sistemIslemi((tx) => tx.select().from(s.bayiler).where(eq(s.bayiler.anahtarOzeti, bayi.bayiAnahtarOzeti(anahtar))));
    expect(eski).toBeUndefined();
    // Tedarikçi bayi yapılamaz; B, A'nın bayilerini görmez
    expect(await vt(B)((tx) => tx.select().from(s.bayiler))).toHaveLength(0);
  });
});
