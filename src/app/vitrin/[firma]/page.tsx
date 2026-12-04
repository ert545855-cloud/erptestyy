import { notFound, redirect } from "next/navigation";
import { kiraciIslemi } from "@/db";
import { firmaBul } from "@/modules/kiraci/baglam";
import { katalog, magazaBilgisi, satisaAcik } from "@/modules/magaza/katalog";
import { magazaKartAcik } from "@/modules/magaza/odeme";
import { Vitrin } from "./vitrin";
export const dynamic = "force-dynamic";
export default async function Sayfa({
  params,
}: {
  params: Promise<{ firma: string }>;
}) {
  const { firma } = await params;
  const f = await firmaBul(firma);
  if (!f && firma === "ornek") redirect("/ornek-magaza");
  if (!f || f.durum !== "aktif") notFound();
  const bilgiler = await kiraciIslemi(
    { firmaId: f.id, kullaniciId: null },
    async (tx) => {
      const m = await magazaBilgisi(tx);
      if (!m?.yayinda || !(await satisaAcik(tx))) return null;
      const urunler = (await katalog(tx, true)).map(
        ({ id, ad, aciklama, resim, fiyat, stok, koleksiyon, ref }) => ({
          id,
          ad,
          aciklama,
          resim,
          fiyat,
          stok, koleksiyon,
          tedarik: !!ref,
        }),
      );
      return { m, urunler, kart: await magazaKartAcik(tx) };
    },
  );
  if (!bilgiler) notFound();
  return <Vitrin slug={firma} {...bilgiler} />;
}
