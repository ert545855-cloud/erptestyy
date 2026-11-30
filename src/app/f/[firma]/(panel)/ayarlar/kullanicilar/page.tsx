import { asc } from "drizzle-orm";
import { roller } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { bekleyenDavetler, uyeListesi } from "@/modules/ayarlar/servis";
import { Kart, KartAdi, KartBaslik, KartIcerik, Rozet, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { tarihYazi } from "@/lib/tarih";
import { DavetFormu, UyeSatiri } from "./formlar";

export const metadata = { title: "Kullanıcılar" };

export default async function Kullanicilar({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "kullanicilar");
  const v = await kiraciOku(k, async (tx) => ({
    uyeler: await uyeListesi(tx),
    davetler: await bekleyenDavetler(tx),
    roller: await tx.select({ id: roller.id, ad: roller.ad, kod: roller.kod }).from(roller).orderBy(asc(roller.ad)),
  }));
  const duzenler = izinVar(k, "kullanicilar", "duzenle") && !k.saltOkunur;
  const aktifSayisi = v.uyeler.filter((u) => u.aktif).length;

  return (
    <>
      <SayfaBasligi
        baslik="Kullanıcılar"
        aciklama={`${aktifSayisi} aktif kullanıcı${k.paket.kullaniciLimiti !== null ? ` · paket limiti ${k.paket.kullaniciLimiti}` : " · sınırsız"}`}
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Tablo>
            <TBaslik>
              <TSatir>
                <TB>Kullanıcı</TB>
                <TB>Rol</TB>
                <TB>Durum</TB>
                <TB />
              </TSatir>
            </TBaslik>
            <TGovde>
              {v.uyeler.map((u) => (
                <UyeSatiri
                  key={u.uyelikId}
                  uye={{ ...u, eklenme: tarihYazi(u.eklenme) }}
                  roller={v.roller.filter((r) => r.kod !== "sahip" || u.rolKod === "sahip")}
                  duzenler={duzenler && u.kullaniciId !== k.kullanici.id}
                />
              ))}
            </TGovde>
          </Tablo>
          {v.davetler.length > 0 && (
            <>
              <h2 className="mb-2 mt-6 font-semibold">Bekleyen davetler</h2>
              <ul className="divide-y rounded-lg border text-sm">
                {v.davetler.map((d) => (
                  <li key={d.id} className="flex justify-between px-4 py-2">
                    <span>{d.eposta} <Rozet tur="gri" className="ml-2">{d.rol}</Rozet></span>
                    <span className="text-muted-foreground">son: {tarihYazi(d.sonGecerlilik)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        {izinVar(k, "kullanicilar", "olustur") && !k.saltOkunur && (
          <Kart className="h-fit">
            <KartBaslik>
              <KartAdi>Kullanıcı davet et</KartAdi>
            </KartBaslik>
            <KartIcerik>
              <DavetFormu roller={v.roller.filter((r) => r.kod !== "sahip")} />
              <p className="mt-3 text-xs text-muted-foreground">
                Muhasebeciniz başka firmalara da hizmet veriyorsa aynı e-posta ile tek hesaptan tüm firmalarına erişebilir.
              </p>
            </KartIcerik>
          </Kart>
        )}
      </div>
    </>
  );
}
