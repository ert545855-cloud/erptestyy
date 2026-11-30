import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { Tx } from "@/db";
import { birimler, cariler, kdvOranlari, urunler } from "@/db/schema";
import { tanimlar } from "@/modules/stok/servis";

/** Belge formunun ihtiyaç duyduğu seçenekler (KOBİ ölçeğinde tümü istemciye gönderilir) */
export async function belgeFormVerisi(tx: Tx, yon: "satis" | "alis") {
  const [c, u, t] = await Promise.all([
    tx
      .select({ id: cariler.id, unvan: cariler.unvan, vadeGun: cariler.vadeGun, tip: cariler.tip })
      .from(cariler)
      .where(isNull(cariler.deletedAt))
      .orderBy(asc(cariler.unvan))
      .limit(5000),
    tx
      .select({
        id: urunler.id,
        ad: urunler.ad,
        stokKodu: urunler.stokKodu,
        barkod: urunler.barkod,
        satisFiyatiKurus: urunler.satisFiyatiKurus,
        alisFiyatiKurus: urunler.alisFiyatiKurus,
        kdvDahil: urunler.kdvDahil,
        kdvOrani: kdvOranlari.oran,
        birim: birimler.kisaltma,
      })
      .from(urunler)
      .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
      .innerJoin(birimler, eq(birimler.id, urunler.birimId))
      .where(and(isNull(urunler.deletedAt), eq(urunler.aktif, true)))
      .orderBy(asc(urunler.ad))
      .limit(5000),
    tanimlar(tx),
  ]);
  const uygunCariler = c.filter((x) => x.tip === "her_ikisi" || (yon === "satis" ? x.tip === "musteri" : x.tip === "tedarikci"));
  return {
    cariler: uygunCariler,
    urunler: u,
    depolar: t.depolar.map((d) => ({ id: d.id, ad: d.ad })),
    kdvOranlari: [...new Set([0, ...t.kdvOranlari.map((k) => k.oran)])].sort((a, b) => a - b),
  };
}
