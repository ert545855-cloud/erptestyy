"use server";
import {sql} from "drizzle-orm";
import {kiraciIslemiYap} from "@/modules/kiraci/baglam";
export async function linkPaylasildi() {
  await kiraciIslemiYap("satis","goruntule",async(tx,k)=>{
    await tx.execute(sql`update erp.vitrin_donusum set ilk_paylasim=now() where firma_id=${k.firma.id} and ilk_paylasim is null`);
  });
}
