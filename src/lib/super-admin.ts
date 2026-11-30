import "server-only";
import { env } from "./env";

/** Süper admin: kullanıcı kaydındaki bayrak ya da SUPER_ADMIN_EMAILS listesinde olmak */
export function superAdminMi(u: { email?: string | null; eposta?: string | null; superAdmin?: boolean | null }): boolean {
  if (u.superAdmin) return true;
  const eposta = (u.email ?? u.eposta ?? "").trim().toLowerCase();
  if (!eposta) return false;
  return env()
    .SUPER_ADMIN_EMAILS.split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .includes(eposta);
}
