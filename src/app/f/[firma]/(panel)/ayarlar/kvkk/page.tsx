import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { talepListesi } from "@/modules/ayarlar/servis";
import { DugmeBaglanti, Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, SayfaBasligi, Uyari } from "@/components/ui";
import { tarihSaatYazi } from "@/lib/tarih";
import { KapatmaFormu } from "./kapatma-formu";

export const metadata = { title: "KVKK ve veri" };

export default async function Kvkk({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "ayarlar");
  const talepler = await kiraciOku(k, (tx) => talepListesi(tx));
  return (
    <>
      <SayfaBasligi baslik="KVKK ve verileriniz" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Kart>
          <KartBaslik>
            <KartAdi>Tüm verilerimi dışa aktar</KartAdi>
            <KartAciklama>Ürünler, stok hareketleri, cariler ve hareketleri, belgeler, kasa hareketleri — tek Excel dosyasında, her biri ayrı sayfada.</KartAciklama>
          </KartBaslik>
          <KartIcerik>
            <DugmeBaglanti href={`/api/kvkk/disa-aktar?firma=${firma}`} prefetch={false}>Excel olarak indir</DugmeBaglanti>
            <p className="mt-2 text-xs text-muted-foreground">Hesabınız salt okunur moddayken de kullanılabilir.</p>
          </KartIcerik>
        </Kart>
        {izinVar(k, "abonelik", "duzenle") && (
          <Kart>
            <KartBaslik>
              <KartAdi>Hesap kapatma talebi</KartAdi>
              <KartAciklama>
                Talebiniz destek ekibimize iletilir. Yasal saklama süreleri (VUK/TTK) sonunda verileriniz silinir veya anonimleştirilir.
              </KartAciklama>
            </KartBaslik>
            <KartIcerik>
              <KapatmaFormu />
            </KartIcerik>
          </Kart>
        )}
      </div>
      {talepler.length > 0 && (
        <Uyari className="mt-6">
          <p className="font-medium">Talepleriniz</p>
          <ul className="mt-1 text-sm">
            {talepler.map((t) => (
              <li key={t.id}>{tarihSaatYazi(t.createdAt)} — {t.tip === "hesap_kapatma" ? "Hesap kapatma" : "Veri dışa aktarma"}: {t.durum}</li>
            ))}
          </ul>
        </Uyari>
      )}
    </>
  );
}
