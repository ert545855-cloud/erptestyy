/**
 * Kurulum (modül seçimi) ve arıza/bakım modülü: kayıt, atama, durum akışı, SLA uyarısı, kiracıya fatura,
 * periyodik bakım iş emri üretimi ve kiracı izolasyonu.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type postgres from "postgres";
import { testDbVar, veritabaniniHazirla } from "../yardimci/veritabani";

const d = testDbVar ? describe : describe.skip;

describe("modül hesapları (veritabanısız)", () => {
  it("gerekli modüller eklenir, bilinmeyenler atılır; paket ve firma seçimi birlikte uygulanır", async () => {
    const { modulleriTamamla } = await import("@/modules/kurulum/moduller");
    expect(modulleriTamamla(["satis", "ariza", "yok"])).toEqual(["cari", "satis", "ariza"]);
    const { modulAcik, paketteVar } = await import("@/modules/kiraci/baglam");
    const paket = { kod: "pro", ad: "Pro", moduller: ["stok", "cari", "satis", "ariza"], kullaniciLimiti: null, urunLimiti: null, depoLimiti: null };
    const k = { paket, firmaModulleri: new Set(["ariza", "cari"]) };
    expect(modulAcik(k, "ariza")).toBe(true);
    expect(modulAcik(k, "stok")).toBe(false); // pakette var ama firma kullanmıyor
    expect(paketteVar(k, "stok")).toBe(true);
    expect(modulAcik(k, "kasa")).toBe(false); // pakette yok
    expect(modulAcik(k, "ayarlar")).toBe(true); // her zaman açık
    expect(modulAcik({ paket, firmaModulleri: null }, "stok")).toBe(true); // seçim yapılmamış: paketteki hepsi
  });

  it("bakım periyodu ay sonlarında kırpılır", async () => {
    const { periyotEkle } = await import("@/modules/ariza/servis");
    const g = (s: string) => new Date(`${s}T06:00:00Z`);
    expect(periyotEkle(g("2026-01-31"), "ay", 1).toISOString().slice(0, 10)).toBe("2026-02-28");
    expect(periyotEkle(g("2028-02-29"), "yil", 1).toISOString().slice(0, 10)).toBe("2029-02-28");
    expect(periyotEkle(g("2026-03-10"), "hafta", 2).toISOString().slice(0, 10)).toBe("2026-03-24");
    expect(periyotEkle(g("2026-03-10"), "ay", 3).toISOString().slice(0, 10)).toBe("2026-06-10");
  });
});

d("Kurulum ve arıza modülü", () => {
  let ham: postgres.Sql;
  let A: { firmaId: string; kullaniciId: string };
  let B: { firmaId: string; kullaniciId: string };
  let db: typeof import("@/db");
  let s: typeof import("@/db/schema");
  let ar: typeof import("@/modules/ariza/servis");
  let sema: typeof import("@/modules/ariza/sema");
  let k: Awaited<ReturnType<typeof import("@/modules/kiraci/arka-plan").arkaPlanKiracisi>>;
  let cariId = "";
  let konumId = "";
  let kategoriId = "";
  const vt = <T,>(fn: (tx: import("@/db").Tx) => Promise<T>) => db.kiraciIslemi(A, fn);

  beforeAll(async () => {
    ham = await veritabaniniHazirla();
    db = await import("@/db");
    s = await import("@/db/schema");
    ar = await import("@/modules/ariza/servis");
    sema = await import("@/modules/ariza/sema");
    const kayit = await import("@/modules/kayit/servis");
    A = await kayit.firmaKur(
      { telefon: "05321112233", sifre: "Sifre1234", kvkk: true, kosullar: true, firmaAdi: "Yiğit AVM", altAlanAdi: "yigit-avm", adSoyad: "Yiğit Teknik", eposta: "teknik@yigitavm.com" },
      { ip: null },
    );
    B = await kayit.firmaKur(
      { telefon: "05329998877", sifre: "Sifre1234", kvkk: true, kosullar: true, firmaAdi: "Başka AVM", altAlanAdi: "baska-avm", adSoyad: "Başka Kişi", eposta: "kisi@baska.com" },
      { ip: null },
    );
    k = await vt(async (tx) => (await import("@/modules/kiraci/arka-plan")).arkaPlanKiracisi(tx, A.firmaId, A.kullaniciId));
  });

  afterAll(async () => {
    await ham?.end();
  });

  it("yeni firma ödeme bekler; süper admin paket atayınca aktif olur", async () => {
    const durum = async () => (await db.sistemIslemi((tx) => tx.select({ d: s.abonelikler.durum }).from(s.abonelikler).where(eq(s.abonelikler.firmaId, A.firmaId))))[0]!.d;
    expect(await durum()).toBe("odeme_bekliyor");
    const [pro] = await db.sistemIslemi((tx) => tx.select({ id: s.paketler.id, moduller: s.paketler.moduller }).from(s.paketler).where(eq(s.paketler.kod, "pro")));
    expect(pro!.moduller).toContain("ariza");
    await (await import("@/modules/admin/servis")).paketAta(A.kullaniciId, A.firmaId, pro!.id);
    expect(await durum()).toBe("aktif");
  });

  it("kurulum: seçilen modüller kaydedilir, gerekli modül eklenir, kendi kategorileri oluşturulur", async () => {
    const { modulleriKaydet, kurulumSemasi } = await import("@/modules/kurulum/servis");
    const g = kurulumSemasi.parse({ moduller: ["ariza", "satis"], arizaKategorileri: "Elektrik\nYürüyen merdiven\n\nElektrik\nHVAC" });
    expect(await vt((tx) => modulleriKaydet(tx, k, g.moduller, g.arizaKategorileri, true))).toEqual(["cari", "satis", "ariza"]);
    const [ayar] = await vt((tx) => tx.select().from(s.firmaAyarlari));
    expect(ayar!.moduller).toEqual(["cari", "satis", "ariza"]);
    expect(ayar!.kurulumTamamAt).toBeInstanceOf(Date);
    const kat = await vt((tx) => tx.select({ ad: s.arizaKategorileri.ad }).from(s.arizaKategorileri).orderBy(s.arizaKategorileri.sira));
    expect(kat.map((x) => x.ad)).toEqual(["Elektrik", "Yürüyen merdiven", "HVAC"]);
    // Ayarlar'dan tekrar kaydetmek kategorileri çoğaltmaz
    await vt((tx) => modulleriKaydet(tx, k, ["ariza", "cari", "kasa"]));
    expect(await vt((tx) => tx.select().from(s.arizaKategorileri))).toHaveLength(3);
    kategoriId = (await vt((tx) => tx.select().from(s.arizaKategorileri).where(eq(s.arizaKategorileri.ad, "Yürüyen merdiven"))))[0]!.id;
  });

  it("konuma kiracı bağlanır; arıza kaydı numara, SLA, kiracı ve atamayla açılır", async () => {
    const { cariSemasi } = await import("@/modules/cari/sema");
    const { cariKaydet } = await import("@/modules/cari/servis");
    cariId = await vt((tx) => cariKaydet(tx, k, cariSemasi.parse({ tip: "musteri", unvan: "Moda Mağazacılık A.Ş.", vadeGun: "0" })));
    await vt((tx) => ar.konumKaydet(tx, k, sema.konumSemasi.parse({ ad: "Z-14 Moda", kat: "Zemin", tur: "magaza", cariId })));
    await expect(vt((tx) => ar.konumKaydet(tx, k, sema.konumSemasi.parse({ ad: "z-14 moda", tur: "magaza" })))).rejects.toThrow(/zaten var/);
    konumId = (await vt((tx) => tx.select().from(s.konumlar)))[0]!.id;

    const once = Date.now();
    const id = await vt((tx) =>
      ar.arizaKaydet(tx, k, sema.arizaSemasi.parse({ baslik: "Yürüyen merdiven durdu", kategoriId, konumId, oncelik: "normal", atananKullaniciId: A.kullaniciId, bildiren: "Mağaza müdürü" })),
    );
    const d = (await vt((tx) => ar.arizaDetay(tx, id)))!;
    expect(d.ariza).toMatchObject({ no: "ARZ-00001", durum: "atandi", cariId, oncelik: "normal", tur: "ariza" });
    expect(d.cari).toBe("Moda Mağazacılık A.Ş.");
    const sla = d.ariza.slaHedefAt!.getTime() - once;
    expect(sla).toBeGreaterThan(71.9 * 3600_000);
    expect(sla).toBeLessThan(72.1 * 3600_000);
    expect(d.hareketler.map((h) => h.tip).sort()).toEqual(["atama", "olusturma"]);
    // Kendi kendine atamada bildirim gitmez
    expect(await vt((tx) => tx.select().from(s.bildirimler))).toHaveLength(0);
    const id2 = await vt((tx) => ar.arizaKaydet(tx, k, sema.arizaSemasi.parse({ baslik: "Otopark aydınlatması", oncelik: "acil" })));
    expect((await vt((tx) => ar.arizaDetay(tx, id2)))!.ariza).toMatchObject({ no: "ARZ-00002", durum: "acik", atananKullaniciId: null });
  });

  it("durum akışı, çözüm/maliyet ve kiracıya taslak fatura", async () => {
    const id = (await vt((tx) => tx.select().from(s.arizalar).where(eq(s.arizalar.no, "ARZ-00001"))))[0]!.id;
    await expect(vt((tx) => ar.durumDegistir(tx, k, id, "kapandi"))).rejects.toThrow(/geçilemez/);
    await vt((tx) => ar.durumDegistir(tx, k, id, "islemde"));
    await vt((tx) => ar.durumDegistir(tx, k, id, "cozuldu", "Kontaktör değişti"));
    let a = (await vt((tx) => ar.arizaDetay(tx, id)))!.ariza;
    expect(a.mudahaleAt).toBeInstanceOf(Date);
    expect(a.cozulduAt).toBeInstanceOf(Date);

    await expect(vt((tx) => ar.kiraciyaFaturala(tx, k, id))).rejects.toThrow(/maliyeti girin/);
    await vt((tx) => ar.cozumKaydet(tx, k, sema.cozumSemasi.parse({ id, cozumNotu: "Kontaktör değiştirildi", maliyet: "1.500,00" })));
    const belgeId = await vt((tx) => ar.kiraciyaFaturala(tx, k, id));
    const [b] = await vt((tx) => tx.select().from(s.belgeler).where(eq(s.belgeler.id, belgeId)));
    expect(b).toMatchObject({ tur: "fatura", yon: "satis", durum: "taslak", cariId, araToplamKurus: 150000, kdvToplamKurus: 30000, genelToplamKurus: 180000 });
    const satir = await vt((tx) => tx.select().from(s.belgeSatirlari).where(eq(s.belgeSatirlari.belgeId, belgeId)));
    expect(satir[0]!.aciklama).toBe("Arıza onarımı ARZ-00001: Yürüyen merdiven durdu");
    await expect(vt((tx) => ar.kiraciyaFaturala(tx, k, id))).rejects.toThrow(/zaten kesildi/);
    await expect(vt((tx) => ar.cozumKaydet(tx, k, sema.cozumSemasi.parse({ id, maliyet: "2000" })))).rejects.toThrow(/değiştirilemez/);

    await vt((tx) => ar.durumDegistir(tx, k, id, "kapandi"));
    await vt((tx) => ar.durumDegistir(tx, k, id, "islemde")); // yeniden açılış
    a = (await vt((tx) => ar.arizaDetay(tx, id)))!.ariza;
    expect(a.cozulduAt).toBeNull();
    expect(a.kapandiAt).toBeNull();
  });

  it("SLA aşımı bir kez bildirilir; liste ve özet sayaçları", async () => {
    await vt((tx) => tx.update(s.arizalar).set({ slaHedefAt: new Date(Date.now() - 60_000) }).where(eq(s.arizalar.no, "ARZ-00002")));
    expect(await vt((tx) => ar.slaUyarilari(tx, A.firmaId))).toBe(1);
    expect(await vt((tx) => ar.slaUyarilari(tx, A.firmaId))).toBe(0);
    const bil = await vt((tx) => tx.select().from(s.bildirimler));
    expect(bil.map((x) => x.baslik)).toEqual(["Süre aşıldı: ARZ-00002"]);

    const o = await vt((tx) => ar.arizaOzeti(tx, A.kullaniciId));
    expect(o).toMatchObject({ acik: 2, slaAsan: 1, bana: 1, atanmamis: 1 });
    const acil = await vt((tx) => ar.arizaListesi(tx, A.kullaniciId, { oncelik: "acil" }));
    expect(acil.satirlar.map((x) => x.no)).toEqual(["ARZ-00002"]);
    const ben = await vt((tx) => ar.arizaListesi(tx, A.kullaniciId, { atanan: "ben" }));
    expect(ben.satirlar.map((x) => x.no)).toEqual(["ARZ-00001"]);
    // Teknisyen işi üzerine alır
    await vt((tx) => ar.uzerimeAl(tx, k, acil.satirlar[0]!.id));
    expect((await vt((tx) => ar.arizaDetay(tx, acil.satirlar[0]!.id)))!.ariza).toMatchObject({ durum: "islemde", atananKullaniciId: A.kullaniciId });
  });

  it("periyodik bakım: vadesi gelen plandan iş emri açılır, plan sonraki döneme sarar, tekrar açılmaz", async () => {
    await vt((tx) => ar.ekipmanKaydet(tx, k, sema.ekipmanSemasi.parse({ ad: "Yürüyen merdiven Y2", kod: "YM-02", konumId, kategoriId })));
    const [ek] = await vt((tx) => tx.select().from(s.ekipmanlar));
    const planId = await vt((tx) =>
      ar.bakimPlanKaydet(
        tx,
        k,
        sema.bakimPlanSemasi.parse({ ad: "YM-02 aylık bakım", ekipmanId: ek!.id, kategoriId, periyotBirim: "ay", periyotAralik: "1", sonrakiTarih: "2026-01-10", onceGun: "3", atananKullaniciId: A.kullaniciId, kontrolListesi: "Basamaklar\nAcil stop\n", aktif: "on" }),
      ),
    );
    const simdi = new Date("2026-03-15T08:00:00Z");
    expect(await vt((tx) => ar.bakimIsEmirleriUret(tx, A.firmaId, simdi))).toBe(1);
    const [is] = await vt((tx) => tx.select().from(s.arizalar).where(eq(s.arizalar.bakimPlanId, planId)));
    expect(is).toMatchObject({ tur: "bakim", baslik: "YM-02 aylık bakım", durum: "atandi", ekipmanId: ek!.id });
    expect(ar.trGunu(is!.planlananTarih!)).toBe("2026-01-10");
    expect(is!.kontrolListesi).toEqual([{ madde: "Basamaklar", tamam: false }, { madde: "Acil stop", tamam: false }]);
    let [p] = await vt((tx) => tx.select().from(s.bakimPlanlari));
    expect(ar.trGunu(p!.sonrakiTarih)).toBe("2026-04-10"); // kaçırılan dönemler için ayrı iş emri yok
    expect(await vt((tx) => ar.bakimIsEmirleriUret(tx, A.firmaId, simdi))).toBe(0);
    // 3 gün önceden açılır
    expect(await vt((tx) => ar.bakimIsEmirleriUret(tx, A.firmaId, new Date("2026-04-07T08:00:00Z")))).toBe(1);
    [p] = await vt((tx) => tx.select().from(s.bakimPlanlari));
    expect(ar.trGunu(p!.sonrakiTarih)).toBe("2026-05-10");

    await vt((tx) => ar.kontrolIsaretle(tx, is!.id, 1, true));
    const [son] = await vt((tx) => tx.select().from(s.arizalar).where(eq(s.arizalar.id, is!.id)));
    expect(son!.kontrolListesi[1]).toEqual({ madde: "Acil stop", tamam: true });
  });

  it("başka firma arıza kayıtlarını, konumları ve planları göremez", async () => {
    const r = await db.kiraciIslemi(B, async (tx) => ({
      a: await tx.select().from(s.arizalar),
      k: await tx.select().from(s.konumlar),
      p: await tx.select().from(s.bakimPlanlari),
      h: await tx.select().from(s.arizaHareketleri),
    }));
    expect(r).toEqual({ a: [], k: [], p: [], h: [] });
    await expect(db.kiraciIslemi(B, (tx) => tx.insert(s.arizalar).values({ firmaId: A.firmaId, no: "X", baslik: "x" }))).rejects.toThrow();
  });
});
