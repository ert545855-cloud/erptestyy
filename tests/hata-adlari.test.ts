/**
 * Canlı derlemede sınıf adları küçültülür; kullanıcıya gösterilecek iş hataları adlarını this.name ile
 * taşımalı, yoksa "Bu cari kodu kullanılıyor" gibi mesajlar genel "beklenmeyen hata"ya dönüşür.
 */
import { expect, it } from "vitest";

it("iş hata sınıfları adlarını kendileri tanımlar", async () => {
  const siniflar: [string, new (m: string) => Error][] = [
    ["StokHatasi", (await import("@/modules/stok/servis")).StokHatasi],
    ["KasaHatasi", (await import("@/modules/kasa/servis")).KasaHatasi],
    ["CariHatasi", (await import("@/modules/cari/servis")).CariHatasi],
    ["BelgeHatasi", (await import("@/modules/satis/servis")).BelgeHatasi],
    ["KayitHatasi", (await import("@/modules/kayit/servis")).KayitHatasi],
    ["AyarHatasi", (await import("@/modules/ayarlar/servis")).AyarHatasi],
    ["KullaniciHatasi", (await import("@/lib/islem")).KullaniciHatasi],
  ];
  for (const [ad, S] of siniflar) expect(new S("x").name).toBe(ad);
});
