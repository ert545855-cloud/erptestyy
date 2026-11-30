import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { tanimlar } from "@/modules/stok/servis";
import { Kart, SayfaBasligi } from "@/components/ui";
import { UrunFormu } from "../urun-formu";

export const metadata = { title: "Yeni ürün" };

export default async function YeniUrun({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "stok", "olustur");
  const t = await kiraciOku(k, (tx) => tanimlar(tx));
  return (
    <>
      <SayfaBasligi baslik="Yeni ürün" />
      <Kart className="p-5">
        <UrunFormu taban={k.taban} birimler={t.birimler} kdvOranlari={t.kdvOranlari} kategoriler={t.kategoriler} />
      </Kart>
    </>
  );
}
