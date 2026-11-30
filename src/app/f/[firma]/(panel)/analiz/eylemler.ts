"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { islem, type IslemSonucu } from "@/lib/islem";
import { kiraciIslemiYap } from "@/modules/kiraci/baglam";
import { satinAlmaTaslaklari } from "@/modules/analiz/servis";

const kalemSemasi = z.array(z.object({ urunId: z.string().uuid(), tedarikciId: z.string().uuid("Tedarikçi seçin"), miktar: z.coerce.number().positive().max(1_000_000) })).min(1, "Ürün seçin").max(500);

/** Stok tahmini ekranında seçilen ürünler için tedarikçi başına taslak alış siparişi */
export async function satinAlmaEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const kalemler = kalemSemasi.parse(JSON.parse(String(fd.get("kalemler") ?? "[]")));
    const idler = await kiraciIslemiYap("satis", "olustur", (tx, k) => satinAlmaTaslaklari(tx, k, kalemler));
    revalidatePath("/f/[firma]/belgeler/alis", "page");
    return `${idler.length} taslak alış siparişi oluşturuldu. Alış belgelerinden kontrol edip onaylayın.`;
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}
