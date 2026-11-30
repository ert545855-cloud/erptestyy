import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "./env";

function anahtar(): Buffer {
  const k = Buffer.from(env().ENCRYPTION_KEY, "base64");
  if (k.length !== 32) throw new Error("ENCRYPTION_KEY base64 kodlu 32 bayt olmalı (openssl rand -base64 32)");
  return k;
}

/** AES-256-GCM ile şifreler → "iv.tag.veri" (base64url) */
export function sifrele(acikMetin: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", anahtar(), iv);
  const veri = Buffer.concat([c.update(acikMetin, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), veri].map((b) => b.toString("base64url")).join(".");
}

export function coz(sifreli: string): string {
  const [iv, tag, veri] = sifreli.split(".").map((p) => Buffer.from(p, "base64url"));
  if (!iv || !tag || !veri) throw new Error("Bozuk şifreli veri");
  const d = createDecipheriv("aes-256-gcm", anahtar(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(veri), d.final()]).toString("utf8");
}

export function sha256(metin: string): string {
  return createHash("sha256").update(metin).digest("hex");
}

export function rastgeleToken(bayt = 32): string {
  return randomBytes(bayt).toString("base64url");
}
