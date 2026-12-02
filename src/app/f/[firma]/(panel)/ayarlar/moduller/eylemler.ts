"use server";

import { revalidatePath } from "next/cache";
import { formVerisi, islem, type IslemSonucu } from "@/lib/islem";
import { kiraciIslemiYap } from "@/modules/kiraci/baglam";
import { kurulumSemasi, modulleriKaydet } from "@/modules/kurulum/servis";

export async function modulleriKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = kurulumSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("ayarlar", "duzenle", (tx, k) => modulleriKaydet(tx, k, g.moduller));
    revalidatePath("/", "layout");
  }, "Modüller kaydedildi");
}
