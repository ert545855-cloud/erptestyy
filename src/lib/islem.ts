import "server-only";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { z } from "zod";

/** Kullanıcıya olduğu gibi gösterilecek hata */
export class KullaniciHatasi extends Error {
  constructor(m: string) {
    super(m);
    this.name = "KullaniciHatasi";
  }
}

export type IslemSonucu<T = unknown> = {
  ok: boolean;
  mesaj?: string;
  hatalar?: Record<string, string[]>;
  veri?: T;
};

/** Bilinen iş hataları kullanıcıya gösterilir; diğerleri genel mesajla gizlenir */
const GOSTERILEBILIR = new Set([
  "StokHatasi",
  "CariHatasi",
  "BelgeHatasi",
  "KasaHatasi",
  "KayitHatasi",
  "YetkiHatasi",
  "SaltOkunurHatasi",
  "AbonelikHatasi",
  "AlanAdiHatasi",
  "AyarHatasi",
  "KullaniciHatasi",
]);

function pgHatasi(e: unknown): string | null {
  const kod = (e as { code?: string })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;
  const mesaj = (e as { message?: string })?.message ?? "";
  if (kod === "23505") return "Bu kayıt zaten mevcut (benzersiz alan çakışması).";
  if (kod === "23503") return "İlişkili kayıt bulunamadı veya bu kayıt başka kayıtlarca kullanılıyor.";
  if (kod === "42501" || /row-level security/.test(mesaj)) return "Bu işlem için yetkiniz yok veya hesabınız salt okunur modda.";
  if (kod === "P0001") return mesaj.replace(/^.*?:\s*/, "");
  return null;
}

export function hataMesaji(e: unknown): string {
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? "Girdi hatalı";
  if (e instanceof Error && (GOSTERILEBILIR.has(e.constructor.name) || GOSTERILEBILIR.has(e.name))) return e.message;
  const pg = pgHatasi(e);
  if (pg) return pg;
  console.error("[islem] beklenmeyen hata:", e);
  return "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.";
}

export function zodHatalari(e: z.ZodError): Record<string, string[]> {
  const h: Record<string, string[]> = {};
  for (const i of e.issues) {
    const yol = i.path.join(".") || "_";
    (h[yol] ??= []).push(i.message);
  }
  return h;
}

/** Server action sarmalayıcı: Zod doğrulama + hata yakalama + Türkçe mesajlar */
export async function islem<T>(fn: () => Promise<T>, basariMesaji?: string): Promise<IslemSonucu<T>> {
  try {
    const veri = await fn();
    return { ok: true, mesaj: basariMesaji, veri };
  } catch (e) {
    if (isRedirectError(e)) throw e;
    if (e instanceof z.ZodError) return { ok: false, mesaj: "Lütfen işaretli alanları düzeltin.", hatalar: zodHatalari(e) };
    return { ok: false, mesaj: hataMesaji(e) };
  }
}

/** FormData → düz nesne (aynı ada sahip alanlar dizi olur, "a.0.b" → iç içe) */
export function formVerisi(fd: FormData): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    const deger = typeof v === "string" ? v : v;
    if (k in o) {
      const mevcut = o[k];
      o[k] = Array.isArray(mevcut) ? [...mevcut, deger] : [mevcut, deger];
    } else o[k] = deger;
  }
  return o;
}
