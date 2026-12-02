/**
 * ÇOK KİRACILI İZOLASYON TESTLERİ (PostgreSQL RLS)
 * Çalıştırmak için: TEST_DATABASE_URL=postgres://... npm test
 * Veritabanı her çalıştırmada sıfırlanır.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import type postgres from "postgres";
import { testDbVar, veritabaniniHazirla } from "../yardimci/veritabani";

const d = testDbVar ? describe : describe.skip;

/** Drizzle hatayı "Failed query" ile sarar; asıl PostgreSQL mesajı cause içindedir */
async function hata(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "HATA YOK";
  } catch (e) {
    return `${(e as Error).message} ${((e as { cause?: Error }).cause?.message ?? "")}`;
  }
}

d("kiracı izolasyonu (RLS)", () => {
  let ham: postgres.Sql;
  let A: { firmaId: string; kullaniciId: string };
  let B: { firmaId: string; kullaniciId: string };
  // Dinamik içe aktarma: DATABASE_URL test ortamında ayarlandıktan sonra yüklensin
  let db: typeof import("@/db");
  let s: typeof import("@/db/schema");
  let kayit: typeof import("@/modules/kayit/servis");
  let stok: typeof import("@/modules/stok/servis");
  let cari: typeof import("@/modules/cari/servis");
  let satis: typeof import("@/modules/satis/servis");

  const paket = { kod: "pro", ad: "Pro", moduller: ["stok", "cari", "satis", "kasa", "raporlar"], kullaniciLimiti: 5, urunLimiti: 5000, depoLimiti: 1 };
  const bag = (x: { firmaId: string; kullaniciId: string }) => ({
    firma: { id: x.firmaId, ad: "", altAlanAdi: "", durum: "aktif", logoUrl: null },
    kullanici: { id: x.kullaniciId, ad: "Test", eposta: "t@t.com", superAdmin: false },
    paket,
  });
  const kiraci = <T>(x: { firmaId: string; kullaniciId: string }, fn: (tx: import("@/db").Tx) => Promise<T>) =>
    db.kiraciIslemi({ firmaId: x.firmaId, kullaniciId: x.kullaniciId }, fn);

  beforeAll(async () => {
    ham = await veritabaniniHazirla();
    db = await import("@/db");
    s = await import("@/db/schema");
    kayit = await import("@/modules/kayit/servis");
    stok = await import("@/modules/stok/servis");
    cari = await import("@/modules/cari/servis");
    satis = await import("@/modules/satis/servis");
    const ortak = { telefon: "05321234567", sifre: "Sifre1234", kvkk: true as const, kosullar: true as const };
    A = await kayit.firmaKur({ ...ortak, firmaAdi: "A Firması", altAlanAdi: "a-firmasi", adSoyad: "Ali Yılmaz", eposta: "ali@a.com" }, { ip: "127.0.0.1" });
    B = await kayit.firmaKur({ ...ortak, firmaAdi: "B Firması", altAlanAdi: "b-firmasi", adSoyad: "Bora Kaya", eposta: "bora@b.com" }, { ip: null });
  });

  afterAll(async () => {
    await ham?.end();
  });

  it("kayıt tek transaction'da her şeyi kurar", async () => {
    const r = await kiraci(A, async (tx) => ({
      depo: await tx.select().from(s.depolar),
      kdv: await tx.select().from(s.kdvOranlari),
      birim: await tx.select().from(s.birimler),
      rol: await tx.select().from(s.roller),
      ab: await tx.select().from(s.abonelikler),
      ayar: await tx.select().from(s.firmaAyarlari),
      kvkk: await tx.select().from(s.kvkkOnaylari),
      eposta: await tx.select().from(s.epostaKuyrugu),
    }));
    expect(r.depo).toHaveLength(1);
    expect(r.kdv.map((k) => k.oran).sort((x, y) => x - y)).toEqual([1, 10, 20]);
    expect(r.birim.map((b) => b.kisaltma).sort()).toEqual(["ADET", "KG", "LT", "M", "PK"]);
    expect(r.rol.map((x) => x.kod).sort()).toEqual(["muhasebe", "personel", "sahip", "teknisyen", "yonetici"]);
    // Deneme yok: faturalandırma açıksa ödeme beklenir; kurulum sihirbazı henüz tamamlanmadı
    expect(r.ab[0]?.durum).toBe(process.env.BILLING_ENABLED === "false" ? "aktif" : "odeme_bekliyor");
    expect(r.ab[0]?.denemeBitis).toBeNull();
    expect(r.ayar[0]?.kurulumTamamAt).toBeNull();
    expect(r.ayar[0]?.moduller).toBeNull();
    expect(r.kvkk).toHaveLength(2);
    expect(r.eposta[0]?.sablon).toBe("hos_geldin");
  });

  it("aynı alt alan adıyla ikinci kayıt reddedilir ve hiçbir şey oluşmaz", async () => {
    await expect(
      kayit.firmaKur({ telefon: "05321234567", sifre: "Sifre1234", kvkk: true, kosullar: true, firmaAdi: "X", altAlanAdi: "a-firmasi", adSoyad: "Xx Yy", eposta: "x@x.com" }, { ip: null }),
    ).rejects.toThrow(/alınmış/);
    const [k] = (await ham`select count(*)::int as n from erp.kullanicilar where email = 'x@x.com'`) as unknown as { n: number }[];
    expect(k!.n).toBe(0);
  });

  it("A firması B firmasının verisini göremez", async () => {
    await kiraci(B, (tx) => cari.cariKaydet(tx, bag(B), { id: null, tip: "musteri", kod: null, unvan: "B'nin Gizli Müşterisi", vergiNo: null, vergiDairesi: null, adres: null, il: null, ilce: null, telefon: null, eposta: null, riskLimiti: undefined, vadeGun: 0, notlar: null }));
    const aGorur = await kiraci(A, (tx) => tx.select().from(s.cariler));
    const bGorur = await kiraci(B, (tx) => tx.select().from(s.cariler));
    expect(aGorur.find((c) => c.unvan.includes("B'nin"))).toBeUndefined();
    expect(bGorur.map((c) => c.unvan)).toContain("B'nin Gizli Müşterisi");
    // Filtresiz sorgu bile yalnızca kendi firmasını döndürür
    const tumFirmalar = await kiraci(A, (tx) => tx.select().from(s.firmalar));
    expect(tumFirmalar.map((f) => f.id)).toEqual([A.firmaId]);
  });

  it("firma bağlamı olmadan hiçbir kiracı satırı görünmez", async () => {
    const tablolar = (await ham`
      select table_name from information_schema.columns
       where table_schema = 'erp' and column_name = 'firma_id'
         and table_name in (select tablename from pg_tables where schemaname = 'erp')`) as unknown as { table_name: string }[];
    expect(tablolar.length).toBeGreaterThan(25);
    await db.sistemIslemi(async (tx) => {
      await tx.execute(sql`set local role erp_app`);
      for (const { table_name } of tablolar) {
        await tx.execute(sql`savepoint t`);
        try {
          const r = (await tx.execute(sql.raw(`select count(*)::int as n from erp."${table_name}"`))) as unknown as { n: number }[];
          expect(r[0]!.n, table_name).toBe(0);
        } catch (e) {
          // Yetki yoksa (permission denied) bu da erişimin engellendiği anlamına gelir
          expect(String((e as Error).message + ((e as { cause?: Error }).cause?.message ?? ""))).toMatch(/permission denied/);
          await tx.execute(sql`rollback to savepoint t`);
        }
      }
    });
  });

  it("firma_id içeren her tabloda RLS açıktır", async () => {
    const r = (await ham`
      select c.relname, c.relrowsecurity
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'erp' and c.relkind = 'r'
         and exists (select 1 from information_schema.columns i where i.table_schema = 'erp' and i.table_name = c.relname and i.column_name = 'firma_id')`) as unknown as { relname: string; relrowsecurity: boolean }[];
    expect(r.filter((x) => !x.relrowsecurity).map((x) => x.relname)).toEqual([]);
  });

  it("A, B adına kayıt ekleyemez ve B'nin kaydını güncelleyemez", async () => {
    const [bKdv] = await kiraci(B, (tx) => tx.select().from(s.kdvOranlari).limit(1));
    expect(await hata(kiraci(A, (tx) => tx.insert(s.kategoriler).values({ firmaId: B.firmaId, ad: "Sızma" })))).toMatch(/row-level security/);
    const guncellenen = await kiraci(A, (tx) => tx.update(s.kdvOranlari).set({ ad: "hack" }).where(eq(s.kdvOranlari.id, bKdv!.id)).returning());
    expect(guncellenen).toHaveLength(0);
    const silinen = await kiraci(A, (tx) => tx.delete(s.rolIzinleri).where(eq(s.rolIzinleri.firmaId, B.firmaId)).returning());
    expect(silinen).toHaveLength(0);
  });

  it("uygulama rolü firma durumunu, kimlik tablolarını ve abonelikleri değiştiremez", async () => {
    expect(await hata(kiraci(A, (tx) => tx.update(s.firmalar).set({ durum: "aktif" })))).toMatch(/permission denied/);
    expect(await hata(kiraci(A, (tx) => tx.select().from(s.hesaplar)))).toMatch(/permission denied/);
    expect(await hata(kiraci(A, (tx) => tx.select().from(s.oturumlar)))).toMatch(/permission denied/);
    expect(await hata(kiraci(A, (tx) => tx.update(s.abonelikler).set({ durum: "aktif" })))).toMatch(/permission denied/);
  });

  it("stok miktarı hareketlerden hesaplanır; defter değiştirilemez", async () => {
    const t = await kiraci(A, (tx) => stok.tanimlar(tx));
    const urunId = await kiraci(A, (tx) =>
      stok.urunKaydet(tx, bag(A), { id: null, ad: "Test Ürünü", stokKodu: "T-1", barkod: "8690000000017", kategoriId: null, birimId: t.birimler[0]!.id, kdvOraniId: t.kdvOranlari.find((k) => k.oran === 20)!.id, alisFiyati: 1000, satisFiyati: 1500, kdvDahil: false, kritikStok: "5", gorselUrl: null, aciklama: null }),
    );
    const depoId = t.depolar[0]!.id;
    await kiraci(A, (tx) => stok.stokHareketiEkle(tx, bag(A), { urunId, depoId, tip: "giris", miktar: "10" }));
    await kiraci(A, (tx) => stok.stokHareketiEkle(tx, bag(A), { urunId, depoId, tip: "cikis", miktar: "3" }));
    await kiraci(A, (tx) => stok.stokHareketiEkle(tx, bag(A), { urunId, depoId, tip: "sayim", miktar: "6.5" }));
    const b = await kiraci(A, (tx) => stok.stokBakiyeleri(tx, urunId));
    expect(Number(b[0]!.miktar)).toBe(6.5);
    expect(await hata(kiraci(A, (tx) => tx.update(s.stokHareketleri).set({ miktar: "999" })))).toMatch(/permission denied|değiştirilemez/);
    expect(await hata(db.sistemIslemi((tx) => tx.update(s.stokHareketleri).set({ miktar: "999" })))).toMatch(/değiştirilemez/);
    // B, A'nın stok bakiyesini göremez
    const bGorur = await kiraci(B, (tx) => tx.execute(sql`select * from erp.stok_bakiyeleri`));
    expect((bGorur as unknown as unknown[]).length).toBe(0);
  });

  it("satış faturası: stok düşer, cari borçlanır, numara sıralı; iptal ters kayıtla geri alır", async () => {
    const [u] = await kiraci(A, (tx) => tx.select().from(s.urunler).where(eq(s.urunler.stokKodu, "T-1")));
    const cariId = await kiraci(A, (tx) => cari.cariKaydet(tx, bag(A), { id: null, tip: "musteri", kod: null, unvan: "Müşteri 1", vergiNo: null, vergiDairesi: null, adres: null, il: null, ilce: null, telefon: null, eposta: null, riskLimiti: undefined, vadeGun: 30, notlar: null }));
    const satir = { urunId: u!.id, aciklama: "Test Ürünü", miktar: "2", birim: "ADET", birimFiyat: 1500, iskontoYuzde: 0, kdvOrani: 20 };
    const f1 = await kiraci(A, (tx) => satis.belgeKaydet(tx, bag(A), { id: null, tur: "fatura", yon: "satis", cariId, depoId: null, tarih: "2026-11-30", vadeTarihi: null, notlar: null, kdvDahilFiyat: false, satirlar: [satir] }));
    const f2 = await kiraci(A, (tx) => satis.belgeKaydet(tx, bag(A), { id: null, tur: "fatura", yon: "satis", cariId, depoId: null, tarih: "2026-11-30", vadeTarihi: null, notlar: null, kdvDahilFiyat: false, satirlar: [satir] }));
    const [b1, b2] = await kiraci(A, async (tx) => [await satis.belgeDetay(tx, f1), await satis.belgeDetay(tx, f2)]);
    expect(b1!.belgeNo).toBe("SFT2026000000001");
    expect(b2!.belgeNo).toBe("SFT2026000000002");
    expect(b1!.genelToplamKurus).toBe(3600);
    // B firmasının ilk faturası da 1'den başlar (sayaçlar firma bazlı)
    await kiraci(A, (tx) => satis.belgeOnayla(tx, bag(A), f1));
    let bakiye = await kiraci(A, (tx) => stok.stokBakiyeleri(tx, u!.id));
    expect(Number(bakiye[0]!.miktar)).toBe(4.5);
    let c = await kiraci(A, (tx) => cari.cariGetir(tx, cariId));
    expect(c!.bakiyeKurus).toBe(3600);
    await kiraci(A, (tx) => satis.belgeIptal(tx, bag(A), f1));
    bakiye = await kiraci(A, (tx) => stok.stokBakiyeleri(tx, u!.id));
    expect(Number(bakiye[0]!.miktar)).toBe(6.5);
    c = await kiraci(A, (tx) => cari.cariGetir(tx, cariId));
    expect(c!.bakiyeKurus).toBe(0);
  });

  it("denetim kaydı kim/ne zaman/ne değişti bilgisini otomatik tutar", async () => {
    const [u] = await kiraci(A, (tx) => tx.select().from(s.urunler).where(eq(s.urunler.stokKodu, "T-1")));
    await kiraci(A, (tx) => tx.update(s.urunler).set({ satisFiyatiKurus: 1750 }).where(eq(s.urunler.id, u!.id)));
    const kayitlar = await kiraci(A, (tx) => tx.select().from(s.denetimKayitlari).where(eq(s.denetimKayitlari.kayitId, u!.id)));
    const g = kayitlar.find((k) => k.eylem === "guncelle");
    expect(g?.kullaniciId).toBe(A.kullaniciId);
    expect(g?.eski).toMatchObject({ satis_fiyati_kurus: 1500 });
    expect(g?.yeni).toMatchObject({ satis_fiyati_kurus: 1750 });
    expect(await hata(kiraci(A, (tx) => tx.delete(s.denetimKayitlari)))).toMatch(/permission denied/);
    expect(await hata(db.sistemIslemi((tx) => tx.delete(s.denetimKayitlari)))).toMatch(/değiştirilemez/);
    const bGorur = await kiraci(B, (tx) => tx.select().from(s.denetimKayitlari).where(eq(s.denetimKayitlari.kayitId, u!.id)));
    expect(bGorur).toHaveLength(0);
  });

  it("salt okunur firmada yazma veritabanı seviyesinde engellenir", async () => {
    await db.sistemIslemi((tx) => tx.update(s.firmalar).set({ durum: "salt_okunur" }).where(eq(s.firmalar.id, B.firmaId)));
    expect(await hata(kiraci(B, (tx) => tx.insert(s.kategoriler).values({ firmaId: B.firmaId, ad: "Yeni" })))).toMatch(/row-level security/);
    expect((await kiraci(B, (tx) => tx.select().from(s.cariler))).length).toBeGreaterThan(0); // okuma serbest
    // Görüntüleme modu (app.salt_okunur) aktif firmada da yazmayı engeller
    expect(
      await hata(db.kiraciIslemi({ firmaId: A.firmaId, kullaniciId: null, saltOkunur: true }, (tx) => tx.insert(s.kategoriler).values({ firmaId: A.firmaId, ad: "x" }))),
    ).toMatch(/row-level security/);
    await db.sistemIslemi((tx) => tx.update(s.firmalar).set({ durum: "aktif" }).where(eq(s.firmalar.id, B.firmaId)));
  });

  it("muhasebeci senaryosu: bir kullanıcı birden fazla firmaya üye olabilir", async () => {
    const C = await kayit.firmaKur(
      { telefon: "05321234567", sifre: "Sifre1234", kvkk: true, kosullar: true, firmaAdi: "C Firması", altAlanAdi: "c-firmasi", adSoyad: "Ali Yılmaz", eposta: "ALI@a.com" },
      { ip: null },
    );
    expect(C.kullaniciId).toBe(A.kullaniciId);
    const uyelik = (await ham`select count(*)::int as n from erp.uyelikler where kullanici_id = ${A.kullaniciId}`) as unknown as { n: number }[];
    expect(uyelik[0]!.n).toBe(2);
    await expect(
      kayit.firmaKur({ telefon: "05321234567", sifre: "YanlisSifre1", kvkk: true, kosullar: true, firmaAdi: "D", altAlanAdi: "d-firmasi", adSoyad: "Ali Yılmaz", eposta: "ali@a.com" }, { ip: null }),
    ).rejects.toThrow(/mevcut şifrenizi/);
  });
});
