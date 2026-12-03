"use server";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { kiraciIslemiYap, islemIzni } from "@/modules/kiraci/baglam";

export async function magazaKaydet(fd: FormData) {
  const ad = z.string().trim().min(2).max(100).parse(fd.get("ad"));
  const aciklama = z.string().trim().max(600).parse(fd.get("aciklama"));
  const renk = z
    .string()
    .regex(/^#[a-f\d]{6}$/i)
    .parse(fd.get("renk"));
  await kiraciIslemiYap("ayarlar", "duzenle", async (tx, k) => {
    islemIzni(k, "satis", "goruntule");
    await tx.execute(sql`insert into erp.magazalar(firma_id,ad,aciklama,renk,yayinda)
    values(${k.firma.id},${ad},${aciklama},${renk},${fd.has("yayinda")})
    on conflict(firma_id) do update set ad=excluded.ad,aciklama=excluded.aciklama,renk=excluded.renk,yayinda=excluded.yayinda`);
  });
  revalidatePath("/f/[firma]/magaza", "page");
}
export async function urunKaydet(fd: FormData) {
  const id = z.uuid().parse(fd.get("id"));
  const adet = z.coerce
    .number()
    .int()
    .min(0)
    .max(1000000)
    .parse(fd.get("miktar"));
  await kiraciIslemiYap("ayarlar", "duzenle", async (tx, k) => {
    islemIzni(k, "satis", "goruntule");
    const onceki = z.coerce.number().int().parse(fd.get("onceki"));
    const rows =
      await tx.execute(sql`insert into erp.magaza_urunleri(firma_id,urun_id,yayinda,miktar)
    select ${k.firma.id},id,${fd.has("yayinda")},${adet} from erp.urunler where id=${id} and aktif and deleted_at is null
    on conflict(firma_id,urun_id) do update set yayinda=excluded.yayinda,miktar=excluded.miktar
    where magaza_urunleri.miktar=${onceki} returning urun_id`);
    if (!rows.length) throw new Error("Ürün değişti. Sayfayı yenileyin.");
  });
  revalidatePath("/f/[firma]/magaza", "page");
}
