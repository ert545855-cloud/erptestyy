import "server-only";
import { eq, sql } from "drizzle-orm";
import { sistemIslemi } from "@/db";
import { cariler, firmalar, odemeLinkleri } from "@/db/schema";
import { anahtarOzeti } from "@/modules/tahsilat/servis";

/** Herkese açık ödeme sayfası: bağlantı anahtarından (özetiyle) bağlantıyı ve firmayı bulur */
export async function odemeLinkiBul(anahtar: string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(anahtar)) return null;
  return sistemIslemi(async (tx) => {
    const [r] = await tx
      .select({ magaza: sql<boolean>`exists(select 1 from erp.magaza_siparisleri ms where ms.odeme_linki_id = ${odemeLinkleri.id} and ms.firma_id = ${odemeLinkleri.firmaId})`, l: odemeLinkleri, firma: { id: firmalar.id, ad: firmalar.ad, logoUrl: firmalar.logoUrl, durum: firmalar.durum }, cari: cariler })
      .from(odemeLinkleri)
      .innerJoin(firmalar, eq(firmalar.id, odemeLinkleri.firmaId))
      .innerJoin(cariler, eq(cariler.id, odemeLinkleri.cariId))
      .where(eq(odemeLinkleri.anahtarOzeti, anahtarOzeti(anahtar)));
    return r ?? null;
  });
}
