import { notFound } from "next/navigation";
import { izinVar, kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { arizaDetay, cariSecenekleri, secenekler, slaSaatleri } from "@/modules/ariza/servis";
import { Kart, SayfaBasligi } from "@/components/ui";
import { ArizaFormu } from "../../ariza-formu";

export const metadata = { title: "Kaydı düzenle" };

export default async function ArizaDuzenle({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "ariza", "duzenle");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [d, s, cariler, sla] = await kiraciOku(k, (tx) =>
    Promise.all([arizaDetay(tx, id), secenekler(tx), izinVar(k, "cari") ? cariSecenekleri(tx) : null, slaSaatleri(tx)]),
  );
  if (!d) notFound();
  const a = d.ariza;
  return (
    <>
      <SayfaBasligi baslik={`${a.no} düzenle`} />
      <Kart className="max-w-3xl p-5">
        <ArizaFormu taban={k.taban} s={{ ...s, cariler }} slaSaat={sla} v={{ ...a }} />
      </Kart>
    </>
  );
}
