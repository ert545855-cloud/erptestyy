import Link from "next/link";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { hesapListesi } from "@/modules/kasa/servis";
import { DugmeBaglanti, Kart, KartAdi, KartBaslik, KartIcerik, Rozet, SayfaBasligi } from "@/components/ui";
import { tl } from "@/lib/para";
import { HareketFormu, HesapFormu, VirmanFormu } from "./formlar";

export const metadata = { title: "Kasa ve banka" };
const TIP = { kasa: "Kasa", banka: "Banka", pos: "POS" } as const;

export default async function Kasa({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "kasa");
  const hesaplar = await kiraciOku(k, (tx) => hesapListesi(tx));
  const toplam = hesaplar.reduce((a, h) => a + h.bakiyeKurus, 0);
  const yaz = izinVar(k, "kasa", "olustur") && !k.saltOkunur;
  const secenek = hesaplar.map((h) => ({ id: h.id, ad: h.ad }));

  return (
    <>
      <SayfaBasligi baslik="Kasa ve banka" aciklama={`Toplam: ${tl(toplam)}`}>
        <DugmeBaglanti href={`${k.taban}/kasa/gun-sonu`} tur="cerceve" boyut="kucuk">Gün sonu raporu</DugmeBaglanti>
      </SayfaBasligi>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {hesaplar.map((h) => (
          <Link key={h.id} href={`${k.taban}/kasa/${h.id}`}>
            <Kart className="p-5 transition-colors hover:border-primary">
              <div className="flex items-center justify-between">
                <span className="font-medium">{h.ad}</span>
                <Rozet tur="gri">{TIP[h.tip]}</Rozet>
              </div>
              <p className={`mt-3 text-2xl font-semibold tabular-nums ${h.bakiyeKurus < 0 ? "text-destructive" : ""}`}>{tl(h.bakiyeKurus)}</p>
              {h.iban && <p className="mt-1 truncate text-xs text-muted-foreground">{h.iban}</p>}
            </Kart>
          </Link>
        ))}
      </div>
      {yaz && (
        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <Kart>
            <KartBaslik><KartAdi>Giriş / çıkış</KartAdi></KartBaslik>
            <KartIcerik><HareketFormu hesaplar={secenek} /></KartIcerik>
          </Kart>
          <Kart>
            <KartBaslik><KartAdi>Virman (hesaplar arası)</KartAdi></KartBaslik>
            <KartIcerik>{secenek.length > 1 ? <VirmanFormu hesaplar={secenek} /> : <p className="text-sm text-muted-foreground">En az iki hesap gerekir.</p>}</KartIcerik>
          </Kart>
          <Kart>
            <KartBaslik><KartAdi>Yeni hesap</KartAdi></KartBaslik>
            <KartIcerik><HesapFormu /></KartIcerik>
          </Kart>
        </div>
      )}
    </>
  );
}
