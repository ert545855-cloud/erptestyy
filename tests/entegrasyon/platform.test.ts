/**
 * Platform ayarları (şifreli, yalnız süper admin) ve Hostinger alan adı istemcisi (sahte API ile).
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type postgres from "postgres";
import { testDbVar, veritabaniniHazirla } from "../yardimci/veritabani";

const d = testDbVar ? describe : describe.skip;

d("Platform ayarları ve alan adı", () => {
  let ham: postgres.Sql;
  let pa: typeof import("@/modules/platform/ayarlar");
  let h: typeof import("@/modules/alan-adi/hostinger");
  let adminId = "";

  beforeAll(async () => {
    ham = await veritabaniniHazirla();
    pa = await import("@/modules/platform/ayarlar");
    h = await import("@/modules/alan-adi/hostinger");
    const kayit = await import("@/modules/kayit/servis");
    adminId = (
      await kayit.firmaKur(
        { telefon: "05321110000", sifre: "Sifre1234", kvkk: true, kosullar: true, firmaAdi: "Platform Test", altAlanAdi: "platform-test", adSoyad: "Admin Kişi", eposta: "admin@platform.test" },
        { ip: null },
      )
    ).kullaniciId;
  });
  afterAll(async () => {
    await ham?.end();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("ayar şifreli saklanır, okunur ve silinir; uygulama rolü tabloyu göremez", async () => {
    await pa.platformAyariKaydet(adminId, "smtp", {
      host: "smtp.hostinger.com",
      port: 465,
      guvenli: true,
      kullanici: "info@swipeverse.net",
      sifre: "gizli-sifre-123",
      gonderenAd: "SwipeVerse",
      gonderenEposta: "info@swipeverse.net",
    });
    const [satir] = await ham`select deger_sifreli from erp.platform_ayarlari where anahtar = 'smtp'`;
    expect(String(satir!.deger_sifreli)).not.toContain("gizli-sifre-123");
    expect((await pa.platformAyari("smtp"))?.sifre).toBe("gizli-sifre-123");

    const hata = await ham
      .begin(async (t) => {
        await t`set local role erp_app`;
        return t`select * from erp.platform_ayarlari`;
      })
      .then(() => null)
      .catch((e: { code?: string }) => e.code);
    expect(hata).toBe("42501");

    await pa.platformAyariKaydet(adminId, "smtp", null);
    expect(await pa.platformAyari("smtp")).toBeNull();
  });

  it("alan adı sorgusu müsaitlik ve KDV + kâr dahil fiyat döner; bağlama park + SSL çağırır", async () => {
    await pa.platformAyariKaydet(adminId, "hostinger", { token: "t".repeat(40), anaSite: "yigitoperasyon.store", alanAdiKarTl: 100 });
    const istekler: { yol: string; yontem: string; govde: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string, init?: RequestInit) => {
        const url = new URL(u);
        const yontem = init?.method ?? "GET";
        istekler.push({ yol: url.pathname + url.search, yontem, govde: init?.body ? JSON.parse(String(init.body)) : undefined });
        const j = (v: unknown) => new Response(JSON.stringify(v), { status: 200 });
        if (url.pathname === "/api/domains/v1/availability")
          return j([
            { domain: "ornekmagaza.com", is_available: true, is_alternative: false, is_premium: false, restriction: null },
            { domain: "ornekmagaza.net", is_available: false, is_alternative: false, is_premium: false, restriction: null },
          ]);
        if (url.pathname === "/api/billing/v1/catalog") {
          const u2 = url.searchParams.get("name")!.replace(/[.*]/g, "").toLowerCase();
          return j([{ id: `x-domain-${u2}`, name: `.${u2.toUpperCase()} Domain`, prices: [{ id: `x-domain-${u2}-try-1y`, currency: "TRY", price: 74999, first_period_price: 42999, period: 1, period_unit: "year" }] }]);
        }
        if (url.pathname === "/api/hosting/v1/websites") return j({ data: [{ domain: "yigitoperasyon.store", username: "u994552538" }], meta: { last_page: 1 } });
        if (url.pathname.endsWith("/parked-domains") && yontem === "GET") return j([]);
        return j({});
      }),
    );
    const s = await h.alanAdiSorgula("OrnekMagaza");
    expect(s[0]).toMatchObject({ alanAdi: "ornekmagaza.com", musait: true, fiyatKalemi: "x-domain-com-try-1y" });
    expect(s[0]!.fiyatKurus).toBe(Math.ceil(42999 * 1.2) + 10_000);
    expect(s[0]!.yenilemeKurus).toBe(Math.ceil(74999 * 1.2) + 10_000);
    expect(s[1]!.musait).toBe(false);
    expect(istekler[0]!.govde).toEqual({ domain: "ornekmagaza", tlds: ["com", "net", "store", "shop", "online", "org"], with_alternatives: false });

    await expect(h.alanAdiSorgula("ornek.zzz")).rejects.toThrow(/uzantısı/);

    istekler.length = 0;
    await h.siteyeBagla("ornekmagaza.com");
    expect(istekler.map((i) => `${i.yontem} ${i.yol}`).filter((x) => !x.includes("/api/hosting/v1/websites?"))).toEqual([
      "GET /api/hosting/v1/accounts/u994552538/websites/yigitoperasyon.store/parked-domains",
      "POST /api/hosting/v1/accounts/u994552538/websites/yigitoperasyon.store/parked-domains",
      "POST /api/hosting/v1/accounts/u994552538/websites/ornekmagaza.com/ssl/setup",
    ]);
    expect(istekler.find((i) => i.yontem === "POST" && i.yol.endsWith("/parked-domains"))!.govde).toEqual({ parked_domain: "ornekmagaza.com" });
  });
});
