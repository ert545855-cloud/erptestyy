import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { hazirlikListesi } from "@/modules/hazirlik/servis";
import { kargoDurumu, PAZARYERI_KARGOSU } from "@/modules/kargo/servis";
import { SayfaBasligi } from "@/components/ui";
import { HazirlikPaneli } from "./panel";

export const metadata = { title: "Sipariş hazırlama" };

export default async function Hazirlik({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "satis");
  const [acik, kargolanan, kargo] = await kiraciOku(k, async (tx) => [
    await hazirlikListesi(tx),
    await hazirlikListesi(tx, { kargolananlar: true }),
    k.aktifEklentiler.has("kargo") ? await kargoDurumu(tx) : { bagli: false, test: false },
  ] as const);
  const siparisler = [...acik, ...kargolanan].map((s) => ({ ...s, tarih: s.tarih?.toISOString() ?? null, etiketlenebilir: !PAZARYERI_KARGOSU.has(s.platform) }));
  return (
    <>
      <SayfaBasligi
        baslik="Sipariş hazırlama"
        aciklama="Pazaryeri ve web siparişlerini topla, barkod okutarak paketle, faturala ve kargoya ver. Toplama listesi birden çok siparişin ürünlerini tek turda toplamak içindir."
      />
      <HazirlikPaneli siparisler={siparisler} taban={k.taban} yazabilir={izinVar(k, "satis", "olustur")} kargo={kargo} />
    </>
  );
}
