import { izinVar, kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { cariSecenekleri, secenekler, slaSaatleri } from "@/modules/ariza/servis";
import { Kart, SayfaBasligi } from "@/components/ui";
import { ArizaFormu } from "../ariza-formu";

export const metadata = { title: "Yeni arıza kaydı" };

export default async function YeniAriza({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ariza", "olustur");
  const [s, cariler, sla] = await kiraciOku(k, (tx) => Promise.all([secenekler(tx), izinVar(k, "cari") ? cariSecenekleri(tx) : null, slaSaatleri(tx)]));
  return (
    <>
      <SayfaBasligi baslik="Yeni arıza kaydı" />
      <Kart className="max-w-3xl p-5">
        <ArizaFormu taban={k.taban} s={{ ...s, cariler }} slaSaat={sla} />
      </Kart>
    </>
  );
}
