import Link from "next/link";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { eklentiListesi } from "@/modules/ayarlar/servis";
import { Kart, Rozet, SayfaBasligi } from "@/components/ui";
import { EklentiAyarFormu, EklentiDugmesi } from "./formlar";

export const metadata = { title: "Eklentiler" };

const KATEGORI: Record<string, string> = {
  iletisim: "İletişim",
  stok: "Stok",
  finans: "Finans",
  raporlama: "Raporlama",
  entegrasyon: "Entegrasyon",
  diger: "Diğer",
};

export default async function Eklentiler({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "eklentiler");
  const liste = await kiraciOku(k, (tx) => eklentiListesi(tx));
  const duzenler = izinVar(k, "eklentiler", "duzenle") && !k.saltOkunur;

  return (
    <>
      <SayfaBasligi
        baslik="Eklentiler"
        aciklama="İşletmenize gereken özellikleri açın, gerekmeyenleri kapatın. Açık kaynak kurulumlarda kendi eklentinizi de yazabilirsiniz (docs/EKLENTI-GELISTIRME.md)."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {liste.map((e) => {
          const paketUygun = !e.gerekliPaketler?.length || e.gerekliPaketler.includes(k.paket.kod);
          return (
            <Kart key={e.kod} className="flex flex-col p-5">
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{e.ad}</h3>
                    <Rozet tur="gri">{KATEGORI[e.kategori] ?? e.kategori}</Rozet>
                    <span className="text-xs text-muted-foreground">v{e.surum}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{e.aciklama}</p>
                  {!paketUygun && <p className="mt-1 text-xs text-warning">Gerekli paket: {e.gerekliPaketler?.join(", ")}</p>}
                </div>
                {duzenler && <EklentiDugmesi kod={e.kod} aktif={e.aktif} devreDisi={!paketUygun && !e.aktif} />}
                {!duzenler && <Rozet tur={e.aktif ? "basari" : "gri"}>{e.aktif ? "Açık" : "Kapalı"}</Rozet>}
              </div>
              {e.aktif && e.tanim?.ayarAlanlari && e.tanim.ayarAlanlari.length > 0 && (
                <details className="mt-4 border-t pt-3">
                  <summary className="cursor-pointer text-sm font-medium">Ayarlar</summary>
                  <EklentiAyarFormu kod={e.kod} alanlar={e.tanim.ayarAlanlari} degerler={e.ayarlar} saltOkunur={!duzenler} />
                </details>
              )}
              {e.aktif && e.tanim?.menu && (
                <div className="mt-3 flex gap-3 text-sm">
                  {e.tanim.menu.map((m) => (
                    <Link key={m.yol} href={`${k.taban}${m.yol}`} className="text-primary">{m.etiket} →</Link>
                  ))}
                </div>
              )}
            </Kart>
          );
        })}
      </div>
    </>
  );
}
