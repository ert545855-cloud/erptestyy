import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

function dosyalar(dizin: string): string[] {
  return readdirSync(dizin).flatMap((d) => {
    const p = path.join(dizin, d);
    return statSync(p).isDirectory() ? dosyalar(p) : /\.(ts|tsx)$/.test(p) ? [p] : [];
  });
}

const kok = path.resolve(__dirname, "..");

describe("mimari kurallar", () => {
  it("RLS'i atlayan sistemIslemi yalnızca izinli modüllerde kullanılır", () => {
    const izinli = [
      "src/db/index.ts",
      "src/modules/kayit/",
      "src/modules/kiraci/baglam.ts",
      "src/modules/abonelik/servis.ts",
      "src/modules/admin/",
      "src/modules/eposta/servis.ts",
      "src/modules/platform/ayarlar.ts", // süper admin platform ayarları (erp_app erişemez)
      "src/app/api/cron/",
      "src/app/api/saglik/", // yalnızca "select 1"
      "src/app/api/tls-izin/", // alt alan adı varlık kontrolü (Caddy)
      "src/app/api/eticaret/", // webhook: mağaza kimliğinden kiracıyı bulmak (iş kiracı bağlamında yapılır)
      "src/app/(site)/",
      "src/app/api/odeme/", // iyzico dönüşü: ödeme bağlantısından kiracıyı bulmak (iş kiracı bağlamında yapılır)
      "src/lib/auth.ts",
    ];
    const ihlaller = dosyalar(path.join(kok, "src"))
      .map((f) => path.relative(kok, f).replaceAll("\\", "/"))
      .filter((f) => /\bsistemIslemi\b|\bauthDb\b/.test(readFileSync(path.join(kok, f), "utf8")))
      .filter((f) => !izinli.some((i) => f.startsWith(i)));
    expect(ihlaller).toEqual([]);
  });

  it("iş modülleri (stok, cari, satış, kasa, raporlar) yalnızca kiracı transaction'ı (tx) üzerinden çalışır", () => {
    for (const m of ["stok", "cari", "satis", "kasa", "raporlar", "ayarlar"]) {
      for (const f of dosyalar(path.join(kok, "src/modules", m))) {
        const icerik = readFileSync(f, "utf8");
        expect(icerik, f).not.toMatch(/from "postgres"|drizzle\(/);
      }
    }
  });

  it("para alanlarında float sütun yok (yalnızca integer kuruş)", () => {
    const sema = dosyalar(path.join(kok, "src/db/schema")).map((f) => readFileSync(f, "utf8")).join("\n");
    expect(sema).not.toMatch(/real\(|doublePrecision\(/);
    const paraSutunlari = [...sema.matchAll(/(\w+Kurus):\s*(\w+)\(/g)].map((m) => m[2]);
    expect(paraSutunlari.length).toBeGreaterThan(10);
    expect(new Set(paraSutunlari)).toEqual(new Set(["integer"]));
  });
});
