import Link from "next/link";
import { AlarmClock, Landmark, ReceiptText, TrendingUp } from "lucide-react";
import { kiraciGetir, kiraciOku, izinVar } from "@/modules/kiraci/baglam";
import { anaSayfaOzeti } from "@/modules/raporlar/servis";
import { CiroGrafigi } from "@/components/ciro-grafigi";
import {
  DugmeBaglanti,
  Istatistik,
  Kart,
  KartAciklama,
  KartAdi,
  KartBaslik,
  KartIcerik,
  SayfaBasligi,
  Rozet,
} from "@/components/ui";
import { tl, miktarYazi } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";

export const metadata = { title: "Ana sayfa" };

export default async function AnaSayfa({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  const raporGorur = izinVar(k, "raporlar");
  const o = await kiraciOku(k, (tx) => anaSayfaOzeti(tx));
  const t = k.taban;

  return (
    <>
      <SayfaBasligi baslik={`Merhaba, ${k.kullanici.ad.split(" ")[0]}`} aciklama={`${k.firma.ad} · ${tarihYazi(new Date())}`}>
        {izinVar(k, "satis", "olustur") && <DugmeBaglanti href={`${t}/pos`}>Hızlı satış</DugmeBaglanti>}
        {izinVar(k, "stok", "olustur") && (
          <DugmeBaglanti href={`${t}/urunler/yeni`} tur="cerceve">
            Ürün ekle
          </DugmeBaglanti>
        )}
      </SayfaBasligi>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Istatistik
          ikon={ReceiptText}
          etiket="Bugünkü satış"
          deger={tl(o.gunlukSatisKurus)}
          alt={`${o.gunlukSatisAdedi} fatura`}
          href={izinVar(k, "satis") ? `${t}/belgeler/satis` : undefined}
        />
        {raporGorur && (
          <Istatistik ikon={TrendingUp} etiket="Bu ay ciro (KDV hariç)" deger={tl(o.buAyCiroKurus)} alt="Onaylı satış faturaları" href={`${t}/raporlar`} />
        )}
        {izinVar(k, "cari") && (
          <Istatistik
            ikon={AlarmClock}
            etiket="Vadesi geçen alacak"
            deger={tl(o.vadesiGecenToplamKurus)}
            alt={`${o.vadesiGecenler.length} cari`}
            href={`${t}/cariler/yaslandirma`}
          />
        )}
        {izinVar(k, "kasa") && (
          <Istatistik ikon={Landmark} etiket="Kasa + banka toplamı" deger={tl(o.kasaToplamKurus)} alt="Tüm kasa ve banka hesapları" href={`${t}/kasa`} />
        )}
      </div>

      {raporGorur && (
        <Kart className="mt-6">
          <KartBaslik>
            <KartAdi>Aylık ciro</KartAdi>
            <KartAciklama>Son 12 ay, onaylı satış faturaları (KDV hariç)</KartAciklama>
          </KartBaslik>
          <KartIcerik>
            <CiroGrafigi veri={o.aylikCiro} />
          </KartIcerik>
        </Kart>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {izinVar(k, "stok") && (
          <Kart>
            <KartBaslik>
              <KartAdi>Kritik stoklar</KartAdi>
              <KartAciklama>Kritik seviyenin altındaki ürünler</KartAciklama>
            </KartBaslik>
            <KartIcerik>
              {o.kritikStoklar.length === 0 ? (
                <p className="text-sm text-muted-foreground">Kritik seviyenin altında ürün yok. 👍</p>
              ) : (
                <ul className="divide-y">
                  {o.kritikStoklar.map((u) => (
                    <li key={u.id} className="flex items-center justify-between py-2 text-sm">
                      <Link href={`${t}/urunler/${u.id}`} className="hover:underline">
                        {u.ad} <span className="text-muted-foreground">({u.stokKodu})</span>
                      </Link>
                      <Rozet tur="tehlike">
                        {miktarYazi(u.stok)} / {miktarYazi(u.kritik)}
                      </Rozet>
                    </li>
                  ))}
                </ul>
              )}
            </KartIcerik>
          </Kart>
        )}
        {izinVar(k, "cari") && (
          <Kart>
            <KartBaslik>
              <KartAdi>Vadesi geçen alacaklar</KartAdi>
              <KartAciklama>En yüksek gecikmiş bakiyeler</KartAciklama>
            </KartBaslik>
            <KartIcerik>
              {o.vadesiGecenler.length === 0 ? (
                <p className="text-sm text-muted-foreground">Vadesi geçmiş alacak yok.</p>
              ) : (
                <ul className="divide-y">
                  {o.vadesiGecenler.map((c) => (
                    <li key={c.cariId} className="flex items-center justify-between py-2 text-sm">
                      <Link href={`${t}/cariler/${c.cariId}`} className="hover:underline">
                        {c.unvan}
                        {c.enEskiVade && <span className="ml-2 text-xs text-muted-foreground">vade {tarihYazi(c.enEskiVade)}</span>}
                      </Link>
                      <span className="font-medium tabular-nums text-destructive">{tl(c.gecmis)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </KartIcerik>
          </Kart>
        )}
      </div>
    </>
  );
}
