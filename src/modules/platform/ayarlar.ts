import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { sistemIslemi } from "@/db";
import { platformAyarlari } from "@/db/schema";
import { coz, sifrele } from "@/lib/sifreleme";

/**
 * Süper adminin panelden girdiği platform geneli ayarlar. Değerler şifreli saklanır, yalnız sunucuda çözülür.
 * Ortam değişkeni varsa (SMTP_USER vb.) panel ayarı onun yerine geçer.
 */
export const PLATFORM_SEMALARI = {
  smtp: z.object({
    host: z.string().trim().min(3).max(200),
    port: z.coerce.number().int().min(1).max(65535),
    guvenli: z.boolean(),
    kullanici: z.string().trim().min(3).max(200),
    sifre: z.string().min(1).max(500),
    gonderenAd: z.string().trim().min(1).max(100),
    gonderenEposta: z.string().trim().email(),
  }),
  hostinger: z.object({
    token: z.string().trim().min(20).max(500),
    /** Mağaza alan adlarının park edileceği site (ör. yigitoperasyon.store) */
    anaSite: z.string().trim().min(3).max(200),
    /** Satış fiyatına eklenen kâr (TL) */
    alanAdiKarTl: z.coerce.number().min(0).max(10_000).default(0),
  }),
  /** Platformun kendi tahsilatı (abonelik, alan adı) — firmaların iyzico hesaplarından ayrı */
  iyzico: z.object({
    apiKey: z.string().trim().min(10).max(200),
    secretKey: z.string().trim().min(10).max(200),
    merchantId: z.string().trim().max(50).default(""),
    canli: z.boolean(),
  }),
} as const;

export type PlatformAnahtari = keyof typeof PLATFORM_SEMALARI;
export type PlatformDegeri<A extends PlatformAnahtari> = z.output<(typeof PLATFORM_SEMALARI)[A]>;

const onbellek = new Map<string, { deger: unknown; zaman: number }>();
const SURE = 60_000;

export async function platformAyari<A extends PlatformAnahtari>(anahtar: A): Promise<PlatformDegeri<A> | null> {
  const o = onbellek.get(anahtar);
  if (o && Date.now() - o.zaman < SURE) return o.deger as PlatformDegeri<A> | null;
  const [r] = await sistemIslemi((tx) => tx.select().from(platformAyarlari).where(eq(platformAyarlari.anahtar, anahtar)));
  let deger: PlatformDegeri<A> | null = null;
  if (r) {
    try {
      const p = PLATFORM_SEMALARI[anahtar].safeParse(JSON.parse(coz(r.degerSifreli)));
      deger = p.success ? (p.data as PlatformDegeri<A>) : null;
    } catch {
      deger = null;
    }
  }
  onbellek.set(anahtar, { deger, zaman: Date.now() });
  return deger;
}

export async function platformAyariKaydet<A extends PlatformAnahtari>(adminId: string, anahtar: A, deger: PlatformDegeri<A> | null) {
  await sistemIslemi(async (tx) => {
    if (deger === null) await tx.delete(platformAyarlari).where(eq(platformAyarlari.anahtar, anahtar));
    else {
      const degerSifreli = sifrele(JSON.stringify(PLATFORM_SEMALARI[anahtar].parse(deger)));
      await tx
        .insert(platformAyarlari)
        .values({ anahtar, degerSifreli, guncelleyenId: adminId })
        .onConflictDoUpdate({ target: platformAyarlari.anahtar, set: { degerSifreli, guncelleyenId: adminId, updatedAt: new Date() } });
    }
  }, adminId);
  onbellek.delete(anahtar);
}
