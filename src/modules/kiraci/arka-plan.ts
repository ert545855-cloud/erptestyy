import "server-only";
import { eq } from "drizzle-orm";
import type { Tx } from "@/db";
import { abonelikler, firmalar, kullanicilar, paketler } from "@/db/schema";
import { env } from "@/lib/env";
import type { Kiraci } from "./baglam";

/**
 * Oturum olmadan (zamanlayıcı, webhook) firma adına servis çağırmak için asgari kiracı bağlamı.
 * Kiracı transaction'ı İÇİNDE (RLS altında) çağrılmalıdır. İşlemler `kullaniciId` adına kaydedilir
 * (ör. e-ticaret mağazasını bağlayan kişi); yoksa kullanıcısız kaydedilir.
 */
export async function arkaPlanKiracisi(
  tx: Tx,
  firmaId: string,
  kullaniciId: string | null,
): Promise<Pick<Kiraci, "firma" | "kullanici" | "paket">> {
  const [f] = await tx
    .select({ id: firmalar.id, ad: firmalar.ad, altAlanAdi: firmalar.altAlanAdi, durum: firmalar.durum, logoUrl: firmalar.logoUrl })
    .from(firmalar)
    .where(eq(firmalar.id, firmaId));
  if (!f) throw new Error("Firma bulunamadı");
  const [p] = await tx
    .select({
      kod: paketler.kod,
      ad: paketler.ad,
      moduller: paketler.moduller,
      kullaniciLimiti: paketler.kullaniciLimiti,
      urunLimiti: paketler.urunLimiti,
      depoLimiti: paketler.depoLimiti,
    })
    .from(abonelikler)
    .innerJoin(paketler, eq(paketler.id, abonelikler.paketId))
    .where(eq(abonelikler.firmaId, firmaId));
  const [u] = kullaniciId
    ? await tx.select({ id: kullanicilar.id, ad: kullanicilar.name, eposta: kullanicilar.email }).from(kullanicilar).where(eq(kullanicilar.id, kullaniciId))
    : [];
  return {
    firma: f,
    // Kullanıcı bulunamazsa (ayrılmış olabilir) kayıtlar kullanıcısız düşer
    kullanici: { id: u?.id ?? (null as unknown as string), ad: u?.ad ?? "Otomatik", eposta: u?.eposta ?? "", superAdmin: false },
    // baglam.ts ile aynı kural: faturalandırma kapalıysa her şey açık
    paket: !env().BILLING_ENABLED
      ? { kod: "isletme", ad: "Sınırsız", moduller: ["stok", "cari", "satis", "kasa", "raporlar", "ariza", "eklentiler", "coklu_depo"], kullaniciLimiti: null, urunLimiti: null, depoLimiti: null }
      : p ?? { kod: "baslangic", ad: "Başlangıç", moduller: ["stok", "cari"], kullaniciLimiti: 1, urunLimiti: 500, depoLimiti: 1 },
  };
}
