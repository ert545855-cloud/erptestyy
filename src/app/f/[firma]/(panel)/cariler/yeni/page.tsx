import { kiraciGetir, sayfaIzni } from "@/modules/kiraci/baglam";
import { Kart, SayfaBasligi } from "@/components/ui";
import { CariFormu } from "../cari-formu";

export const metadata = { title: "Yeni cari" };

export default async function YeniCari({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "cari", "olustur");
  return (
    <>
      <SayfaBasligi baslik="Yeni cari" />
      <Kart className="max-w-3xl p-5">
        <CariFormu taban={k.taban} />
      </Kart>
    </>
  );
}
