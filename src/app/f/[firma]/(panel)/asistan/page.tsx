import { notFound } from "next/navigation";
import { kiraciGetir, izinVar } from "@/modules/kiraci/baglam";
import { asistanAcik } from "@/modules/asistan/servis";
import { SayfaBasligi, Uyari } from "@/components/ui";
import { Sohbet } from "./sohbet";

export const metadata = { title: "Asistan" };

export default async function Asistan({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const k = await kiraciGetir(firma);
  if (!k.aktifEklentiler.has("asistan")) notFound();
  const oneriler = [
    izinVar(k, "raporlar") && "Bu ay en çok satan 5 ürünüm hangileri?",
    izinVar(k, "cari") && "Vadesi geçmiş alacaklarım kimde, toplam ne kadar?",
    izinVar(k, "stok") && "Hangi ürünler bu hafta tükenecek?",
    izinVar(k, "raporlar") && "Önümüzdeki 30 günde kasa eksiye düşer mi?",
    izinVar(k, "raporlar") && "Geçen ay hangi pazaryeri daha kârlıydı?",
  ].filter((x): x is string => typeof x === "string");
  return (
    <div className="mx-auto max-w-3xl">
      <SayfaBasligi baslik="Asistan" aciklama="İşletmenizle ilgili sorularınızı Türkçe sorun; yanıtlar kendi verinizden hesaplanır." />
      {!asistanAcik() ? (
        <Uyari tur="uyari">Asistan bu sunucuda henüz yapılandırılmadı. Yöneticinizden yapay zekâ anahtarının tanımlanmasını isteyin.</Uyari>
      ) : (
        <Sohbet taban={k.taban} oneriler={oneriler} fisIzni={izinVar(k, "satis", "olustur")} />
      )}
    </div>
  );
}
