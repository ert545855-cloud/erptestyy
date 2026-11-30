import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Tx } from "@/db";
import { bildirimler, kullanicilar, roller, uyelikler } from "@/db/schema";

/** Firmadaki sahip/yönetici kullanıcılar (bildirim ve e-posta alıcıları) */
export async function yoneticiler(tx: Tx, firmaId: string) {
  return tx
    .select({ id: kullanicilar.id, ad: kullanicilar.name, eposta: kullanicilar.email })
    .from(uyelikler)
    .innerJoin(roller, eq(roller.id, uyelikler.rolId))
    .innerJoin(kullanicilar, eq(kullanicilar.id, uyelikler.kullaniciId))
    .where(and(eq(uyelikler.firmaId, firmaId), eq(uyelikler.aktif, true), inArray(roller.kod, ["sahip", "yonetici"])));
}

export async function bildirimGonder(
  tx: Tx,
  firmaId: string,
  p: { baslik: string; mesaj: string; baglanti?: string; kullaniciId?: string | null },
) {
  await tx.insert(bildirimler).values({
    firmaId,
    kullaniciId: p.kullaniciId ?? null,
    baslik: p.baslik,
    mesaj: p.mesaj,
    baglanti: p.baglanti ?? null,
  });
}
