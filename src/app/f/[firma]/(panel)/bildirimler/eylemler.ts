"use server";

import { and, eq, isNull, or } from "drizzle-orm";
import { kiraciIslemi } from "@/db";
import { bildirimler } from "@/db/schema";
import { islem, type IslemSonucu } from "@/lib/islem";
import { aktifSlug, kiraciGetir, SaltOkunurHatasi } from "@/modules/kiraci/baglam";

/** Bildirimler kullanıcının kendi kutusudur; ayrı modül izni gerekmez */
export async function tumunuOkunduYap(): Promise<IslemSonucu> {
  return islem(async () => {
    const k = await kiraciGetir(await aktifSlug());
    if (k.saltOkunur) throw new SaltOkunurHatasi();
    await kiraciIslemi(k.db, (tx) =>
      tx
        .update(bildirimler)
        .set({ okunduAt: new Date() })
        .where(and(isNull(bildirimler.okunduAt), or(isNull(bildirimler.kullaniciId), eq(bildirimler.kullaniciId, k.kullanici.id)))),
    );
  });
}
