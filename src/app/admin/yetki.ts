import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { env } from "@/lib/env";

/**
 * Süper admin doğrulaması: (1) admin alan adından (veya path/single modda /admin) gelinmeli,
 * (2) oturum açık olmalı, (3) kullanıcının super_admin bayrağı veya SUPER_ADMIN_EMAILS'te olması gerekir.
 */
export async function superAdminGerekli() {
  const h = await headers();
  if (env().TENANT_MODE === "subdomain" && h.get("x-admin-alani") !== "1") notFound();
  const o = await auth().api.getSession({ headers: h });
  if (!o) redirect(`${env().APP_URL}/giris`);
  const u = o.user as typeof o.user & { superAdmin?: boolean };
  const listede = env()
    .SUPER_ADMIN_EMAILS.split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .includes(u.email.toLowerCase());
  if (!u.superAdmin && !listede) notFound();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || null;
  return { id: u.id, ad: u.name, eposta: u.email, ip };
}
