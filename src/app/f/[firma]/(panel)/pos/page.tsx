import { asc, isNull } from "drizzle-orm";
import { cariler } from "@/db/schema";
import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { hesapListesi } from "@/modules/kasa/servis";
import { tanimlar } from "@/modules/stok/servis";
import { SayfaBasligi, Uyari } from "@/components/ui";
import { PosEkrani } from "./pos-ekrani";

export const metadata = { title: "Hızlı satış" };

export default async function Pos({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "satis", "olustur");
  sayfaIzni(k, "stok");
  const v = await kiraciOku(k, async (tx) => ({
    hesaplar: await hesapListesi(tx),
    t: await tanimlar(tx),
    cariler: await tx.select({ id: cariler.id, unvan: cariler.unvan }).from(cariler).where(isNull(cariler.deletedAt)).orderBy(asc(cariler.unvan)).limit(3000),
  }));
  return (
    <>
      <SayfaBasligi baslik="Hızlı satış" aciklama="Barkod okutun veya ürün arayın; ödemeyi alın, satış faturası otomatik oluşsun." />
      {k.saltOkunur ? (
        <Uyari tur="hata">Hesabınız salt okunur modda; satış yapılamaz.</Uyari>
      ) : (
        <PosEkrani
          firma={firma}
          taban={k.taban}
          depolar={v.t.depolar.map((d) => ({ id: d.id, ad: d.ad }))}
          hesaplar={v.hesaplar.map((h) => ({ id: h.id, ad: h.ad, tip: h.tip }))}
          cariler={v.cariler}
        />
      )}
    </>
  );
}
