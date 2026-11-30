import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { hazirlikListesi } from "@/modules/hazirlik/servis";
import { SayfaBasligi } from "@/components/ui";
import { HazirlikPaneli } from "./panel";

export const metadata = { title: "Sipariş hazırlama" };

export default async function Hazirlik({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "satis");
  const [acik, kargolanan] = await kiraciOku(k, async (tx) => [await hazirlikListesi(tx), await hazirlikListesi(tx, { kargolananlar: true })]);
  const siparisler = [...acik, ...kargolanan].map((s) => ({ ...s, tarih: s.tarih?.toISOString() ?? null }));
  return (
    <>
      <SayfaBasligi
        baslik="Sipariş hazırlama"
        aciklama="Pazaryeri ve web siparişlerini topla, barkod okutarak paketle, faturala ve kargoya ver. Toplama listesi birden çok siparişin ürünlerini tek turda toplamak içindir."
      />
      <HazirlikPaneli siparisler={siparisler} taban={k.taban} yazabilir={izinVar(k, "satis", "olustur")} />
    </>
  );
}
