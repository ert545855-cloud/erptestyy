import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";

/**
 * OAuth "state" değeri: hangi firma ve kullanıcı için başlatıldığını taşır, imzalıdır ve 15 dakika geçerlidir.
 * Dönüşte aynı kullanıcı oturumuyla doğrulanır (CSRF ve başka firmaya bağlama önlenir).
 */
const imza = (amac: string, govde: string, kullaniciId: string) =>
  createHmac("sha256", env().ENCRYPTION_KEY).update(`oauth:${amac}:${govde}:${kullaniciId}`).digest("base64url").slice(0, 32);

export function durumUret(amac: string, slug: string, kullaniciId: string): string {
  const govde = `${Buffer.from(slug).toString("base64url")}.${Date.now().toString(36)}`;
  return `${govde}.${imza(amac, govde, kullaniciId)}`;
}

/** Geçerliyse firma kısa adını döndürür */
export function durumSlug(durum: string): string | null {
  const [s] = durum.split(".");
  try {
    return s ? Buffer.from(s, "base64url").toString() : null;
  } catch {
    return null;
  }
}

export function durumDogrula(amac: string, durum: string, kullaniciId: string): boolean {
  const p = durum.split(".");
  if (p.length !== 3) return false;
  const govde = `${p[0]}.${p[1]}`;
  const zaman = parseInt(p[1]!, 36);
  if (!Number.isFinite(zaman) || Date.now() - zaman > 15 * 60_000 || zaman > Date.now() + 60_000) return false;
  const a = Buffer.from(imza(amac, govde, kullaniciId));
  const b = Buffer.from(p[2]!);
  return a.length === b.length && timingSafeEqual(a, b);
}
