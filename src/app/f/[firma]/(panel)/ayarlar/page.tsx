import Link from "next/link";
import { eq } from "drizzle-orm";
import { Palette, Users, ShieldCheck, Mail, FileLock2, History, ChevronRight, Calculator, Handshake, LayoutGrid } from "lucide-react";
import { firmalar } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { Kart, KartAdi, KartBaslik, KartIcerik, SayfaBasligi } from "@/components/ui";
import { FirmaBilgiFormu } from "./formlar";

export const metadata = { title: "Ayarlar" };

export default async function Ayarlar({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  if (!izinVar(k, "ayarlar") && !izinVar(k, "kullanicilar")) sayfaIzni(k, "ayarlar");
  const [f] = await kiraciOku(k, (tx) => tx.select().from(firmalar).where(eq(firmalar.id, k.firma.id)));
  const t = k.taban;
  const bolumler = [
    { yol: "/ayarlar/moduller", ad: "Modüller", aciklama: "Kullandığınız özellikleri açıp kapatın", ikon: LayoutGrid, izin: izinVar(k, "ayarlar") },
    { yol: "/ayarlar/tema", ad: "Tema ve görünüm", aciklama: "Renk, logo, yazı tipi, köşe yuvarlaklığı", ikon: Palette, izin: izinVar(k, "ayarlar") },
    { yol: "/ayarlar/kullanicilar", ad: "Kullanıcılar", aciklama: "Davet, rol atama, pasifleştirme", ikon: Users, izin: izinVar(k, "kullanicilar") },
    { yol: "/ayarlar/musavir", ad: "Mali müşavir", aciklama: "Müşavirinizi ücretsiz davet edin, ay sonu paketi", ikon: Calculator, izin: izinVar(k, "kullanicilar") },
    { yol: "/ayarlar/bayiler", ad: "Bayi portalı", aciklama: "Bayilerinize kendi fiyatlarıyla sipariş ekranı", ikon: Handshake, izin: izinVar(k, "ayarlar") },
    { yol: "/ayarlar/roller", ad: "Roller ve izinler", aciklama: "Özel rol oluşturun, modül izinlerini düzenleyin", ikon: ShieldCheck, izin: izinVar(k, "kullanicilar") },
    { yol: "/ayarlar/eposta", ad: "E-posta", aciklama: "Kendi SMTP hesabınız ve e-posta şablonları", ikon: Mail, izin: izinVar(k, "ayarlar") },
    { yol: "/ayarlar/kvkk", ad: "KVKK ve veri", aciklama: "Tüm verinizi dışa aktarın, hesap kapatma", ikon: FileLock2, izin: izinVar(k, "ayarlar") },
    { yol: "/ayarlar/denetim", ad: "Denetim kaydı", aciklama: "Kim, ne zaman, neyi değiştirdi", ikon: History, izin: izinVar(k, "ayarlar") },
  ].filter((b) => b.izin);

  return (
    <>
      <SayfaBasligi baslik="Ayarlar" />
      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {bolumler.map((b) => (
          <Link key={b.yol} href={`${t}${b.yol}`}>
            <Kart className="flex items-center gap-4 p-4 transition-colors hover:border-primary">
              <b.ikon className="h-6 w-6 text-primary" />
              <div className="flex-1">
                <p className="font-medium">{b.ad}</p>
                <p className="text-xs text-muted-foreground">{b.aciklama}</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Kart>
          </Link>
        ))}
      </div>
      {izinVar(k, "ayarlar") && f && (
        <Kart className="max-w-3xl">
          <KartBaslik>
            <KartAdi>Firma bilgileri</KartAdi>
          </KartBaslik>
          <KartIcerik>
            <FirmaBilgiFormu
              saltOkunur={!izinVar(k, "ayarlar", "duzenle") || k.saltOkunur}
              v={{ ad: f.ad, vergiNo: f.vergiNo ?? "", vergiDairesi: f.vergiDairesi ?? "", adres: f.adres ?? "", telefon: f.telefon ?? "", eposta: f.eposta ?? "", logoUrl: f.logoUrl ?? "" }}
            />
          </KartIcerik>
        </Kart>
      )}
    </>
  );
}
