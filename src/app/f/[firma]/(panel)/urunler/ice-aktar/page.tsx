import { kiraciGetir, sayfaIzni } from "@/modules/kiraci/baglam";
import { DugmeBaglanti, Kart, SayfaBasligi } from "@/components/ui";
import { ICE_AKTARMA_BASLIKLARI } from "@/modules/stok/ice-aktar";
import { IceAktarFormu } from "./form";

export const metadata = { title: "Excel'den ürün aktar" };

export default async function IceAktar({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "stok", "olustur");
  return (
    <>
      <SayfaBasligi baslik="Excel'den ürün aktar" aciklama="Stok koduna göre: varsa güncellenir, yoksa yeni ürün eklenir.">
        <DugmeBaglanti href={`/api/disa-aktar/urun-sablonu?firma=${firma}`} tur="cerceve" prefetch={false}>
          Şablonu indir
        </DugmeBaglanti>
      </SayfaBasligi>
      <Kart className="max-w-2xl p-5">
        <p className="mb-4 text-sm text-muted-foreground">
          Sütunlar: {ICE_AKTARMA_BASLIKLARI.join(", ")}. Birim (ADET, KG, LT, M, PK) ve KDV (1, 10, 20) firmanızda tanımlı
          olmalıdır. Kategori yoksa otomatik oluşturulur. En fazla 5.000 satır.
        </p>
        <IceAktarFormu taban={k.taban} />
      </Kart>
    </>
  );
}
