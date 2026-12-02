import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { secenekler, trGunu } from "@/modules/ariza/servis";
import { Kart, SayfaBasligi } from "@/components/ui";
import { BakimFormu } from "../bakim-formu";

export const metadata = { title: "Yeni bakım planı" };

export default async function YeniBakim({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ariza", "olustur");
  const s = await kiraciOku(k, (tx) => secenekler(tx));
  return (
    <>
      <SayfaBasligi baslik="Yeni bakım planı" />
      <Kart className="max-w-3xl p-5">
        <BakimFormu taban={k.taban} s={s} v={{ sonrakiTarih: trGunu(new Date()) }} />
      </Kart>
    </>
  );
}
