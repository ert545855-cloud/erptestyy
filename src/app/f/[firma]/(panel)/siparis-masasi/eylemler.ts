"use server";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { kiraciIslemiYap } from "@/modules/kiraci/baglam";
import { islem, KullaniciHatasi } from "@/lib/islem";
export async function planKaydet(id: string, eski: string | null, gun: string) {
  return islem(async () => {
    const g = z
      .object({
        id: z.uuid(),
        gun: z.union([z.iso.date(), z.literal("")]),
        eski: z.iso.date().nullable(),
      })
      .parse({ id, gun, eski });
    await kiraciIslemiYap("satis", "duzenle", async (tx) => {
      const r = await tx.execute(
        sql`update erp.eticaret_siparisleri set planlanan_kargo_gunu=${g.gun || null}::date where id=${g.id} and planlanan_kargo_gunu is not distinct from ${g.eski}::date returning id`,
      );
      if (!r.length)
        throw new KullaniciHatasi("Plan değişti. Sayfayı yenileyin.");
    });
    revalidatePath("/f/[firma]/siparis-masasi", "page");
  }, "Kargo günü kaydedildi.");
}
