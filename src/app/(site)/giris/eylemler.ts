"use server";

import { headers } from "next/headers";
import { and, asc, eq, isNull } from "drizzle-orm";
import { sistemIslemi } from "@/db";
import { firmalar, roller, uyelikler } from "@/db/schema";
import { auth } from "@/lib/auth";
import { adminAdresi, firmaAdresi } from "@/lib/adresler";
import { superAdminMi } from "@/lib/super-admin";

/** Giriş yapan kullanıcının üye olduğu firmalar (muhasebeci senaryosu: birden çok) */
export async function firmalarim() {
  const o = await auth().api.getSession({ headers: await headers() });
  if (!o) return { girisli: false as const, firmalar: [], admin: null };
  const liste = await sistemIslemi((tx) =>
    tx
      .select({ ad: firmalar.ad, slug: firmalar.altAlanAdi, rol: roller.ad, durum: firmalar.durum })
      .from(uyelikler)
      .innerJoin(firmalar, eq(firmalar.id, uyelikler.firmaId))
      .innerJoin(roller, eq(roller.id, uyelikler.rolId))
      .where(and(eq(uyelikler.kullaniciId, o.user.id), eq(uyelikler.aktif, true), isNull(firmalar.deletedAt)))
      .orderBy(asc(firmalar.ad)),
  );
  const superAdmin = superAdminMi(o.user as { email: string; superAdmin?: boolean });
  return {
    girisli: true as const,
    ad: o.user.name,
    firmalar: liste.map((f) => ({ ...f, adres: firmaAdresi(f.slug) })),
    admin: superAdmin ? adminAdresi() : null,
  };
}
