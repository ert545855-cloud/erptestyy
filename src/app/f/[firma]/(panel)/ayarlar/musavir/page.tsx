import Link from "next/link";
import { eq } from "drizzle-orm";
import { roller } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { bekleyenDavetler, MUSAVIR_ROLU, uyeListesi } from "@/modules/ayarlar/servis";
import { Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, Rozet, SayfaBasligi, Uyari } from "@/components/ui";
import { tarihYazi } from "@/lib/tarih";
import { MusavirDavetFormu } from "./form";

export const metadata = { title: "Mali müşavir" };

export default async function Musavir({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "kullanicilar");
  const v = await kiraciOku(k, async (tx) => {
    const [rol] = await tx.select({ id: roller.id, ad: roller.ad }).from(roller).where(eq(roller.kod, MUSAVIR_ROLU));
    const uyeler = (await uyeListesi(tx)).filter((u) => u.rolKod === MUSAVIR_ROLU);
    const davetler = rol ? (await bekleyenDavetler(tx)).filter((d) => d.rol === rol.ad) : [];
    return { rol, uyeler, davetler };
  });
  const davetEdebilir = izinVar(k, "kullanicilar", "olustur") && !k.saltOkunur;
  return (
    <>
      <SayfaBasligi baslik="Mali müşavir" aciklama="Müşavirinize salt okunur erişim verin; faturaları, carileri ve raporları kendisi görsün, ay sonu paketini tek tıkla indirsin.">
        <Link href={`${k.taban}/ayarlar`} className="text-sm text-primary">← Ayarlar</Link>
      </SayfaBasligi>
      <div className="grid gap-4 lg:grid-cols-2">
        <Kart>
          <KartBaslik>
            <KartAdi>Müşaviri davet et</KartAdi>
            <KartAciklama>Mali müşavir kullanıcı limitinize sayılmaz. Bir müşavir tek hesapla tüm müşteri firmalarına girer.</KartAciklama>
          </KartBaslik>
          <KartIcerik>
            {!v.rol ? (
              <Uyari tur="uyari">Bu firmada &quot;Muhasebe&quot; rolü bulunamadı.</Uyari>
            ) : davetEdebilir ? (
              <MusavirDavetFormu rolId={v.rol.id} />
            ) : (
              <p className="text-sm text-muted-foreground">Davet gönderme yetkiniz yok.</p>
            )}
            <ul className="mt-4 space-y-2 text-sm">
              {v.uyeler.map((u) => (
                <li key={u.uyelikId} className="flex items-center justify-between gap-2">
                  <span>
                    {u.ad} <span className="text-xs text-muted-foreground">{u.eposta}</span>
                  </span>
                  <Rozet tur={u.aktif ? "basari" : "gri"}>{u.aktif ? "Erişimi var" : "Pasif"}</Rozet>
                </li>
              ))}
              {v.davetler.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{d.eposta}</span>
                  <Rozet tur="uyari">Davet bekliyor · {tarihYazi(d.sonGecerlilik)}</Rozet>
                </li>
              ))}
            </ul>
          </KartIcerik>
        </Kart>
        <Kart>
          <KartBaslik>
            <KartAdi>Müşavir ne görür?</KartAdi>
          </KartBaslik>
          <KartIcerik className="space-y-2 text-sm text-muted-foreground">
            <p>Cariler, satış ve alış belgeleri, kasa-banka, stok ve raporları görür ve dışa aktarır; hiçbir kaydı değiştiremez.</p>
            <p>
              <b className="text-foreground">Ay sonu paketi:</b> Raporlar → Ay sonu bölümünden seçilen ayın KDV özeti, faturalar (e-belge numaralarıyla), tahsilat/ödemeler, kasa-banka, cari bakiyeler, pazaryeri kesintileri ve stok değeri tek Excel dosyasında iner.
            </p>
            <p>
              <b className="text-foreground">Müşavir portalı:</b> Müşaviriniz giriş yaptıktan sonra <code>/musavir</code> sayfasında erişimi olan tüm firmaların aylık KDV özetini yan yana görür ve paketleri oradan indirir.
            </p>
            <Link href={`${k.taban}/raporlar?rapor=ay-sonu`} className="inline-block text-primary">
              Ay sonu paketine git →
            </Link>
          </KartIcerik>
        </Kart>
      </div>
    </>
  );
}
