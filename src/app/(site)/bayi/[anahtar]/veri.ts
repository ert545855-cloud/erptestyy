import "server-only";
import { eq } from "drizzle-orm";
import { kiraciIslemi, sistemIslemi } from "@/db";
import { bayiler, cariler, firmalar } from "@/db/schema";
import { bayiAnahtarOzeti, type Bayi } from "@/modules/bayi/servis";
import type { Tx } from "@/db";

/** Bayi bağlantısından bayiyi ve firmayı bulur (yalnız açık bayi ve aktif firma) */
export async function bayiBul(anahtar: string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(anahtar)) return null;
  const r = await sistemIslemi(async (tx) => {
    const [x] = await tx
      .select({ b: bayiler, firma: { id: firmalar.id, ad: firmalar.ad, logoUrl: firmalar.logoUrl, durum: firmalar.durum, telefon: firmalar.telefon }, unvan: cariler.unvan })
      .from(bayiler)
      .innerJoin(firmalar, eq(firmalar.id, bayiler.firmaId))
      .innerJoin(cariler, eq(cariler.id, bayiler.cariId))
      .where(eq(bayiler.anahtarOzeti, bayiAnahtarOzeti(anahtar)));
    return x ?? null;
  });
  if (!r || !r.b.aktif || r.firma.durum !== "aktif") return null;
  return r;
}

/** Bayinin firması bağlamında (RLS altında) çalışır */
export const bayiVt = <T,>(b: Bayi, fn: (tx: Tx) => Promise<T>) => kiraciIslemi<T>({ firmaId: b.firmaId, kullaniciId: b.kullaniciId }, fn);
