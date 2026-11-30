import { kiraciGetir, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { SayfaBasligi } from "@/components/ui";
import { TemaDuzenleyici } from "./tema-duzenleyici";

export const metadata = { title: "Tema" };

export default async function Tema({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ayarlar");
  return (
    <>
      <SayfaBasligi baslik="Tema ve görünüm" aciklama="Paneli markanıza göre özelleştirin. Değişiklikler tüm kullanıcılarınıza, giriş sayfanıza, belgelere ve e-postalara yansır." />
      <TemaDuzenleyici baslangic={k.tema} saltOkunur={!izinVar(k, "ayarlar", "duzenle") || k.saltOkunur} />
    </>
  );
}
