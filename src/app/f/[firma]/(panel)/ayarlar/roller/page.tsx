import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { rolListesi } from "@/modules/ayarlar/servis";
import { EYLEMLER, MODULLER } from "@/modules/yetki/izinler";
import { Kart, Rozet, SayfaBasligi } from "@/components/ui";
import { RolFormu } from "./rol-formu";

export const metadata = { title: "Roller" };

export default async function Roller({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "kullanicilar");
  const liste = await kiraciOku(k, (tx) => rolListesi(tx));
  const duzenler = izinVar(k, "kullanicilar", "duzenle") && !k.saltOkunur;
  return (
    <>
      <SayfaBasligi baslik="Roller ve izinler" aciklama="Modül bazlı izin tablosu. İhtiyacınıza göre özel roller oluşturabilirsiniz." />
      <div className="space-y-4">
        {liste.map((r) => (
          <Kart key={r.id} className="p-5">
            <details>
              <summary className="flex cursor-pointer items-center gap-2">
                <span className="font-semibold">{r.ad}</span>
                {r.sistemRolu ? <Rozet tur="gri">Sistem</Rozet> : <Rozet>Özel</Rozet>}
                <span className="text-sm text-muted-foreground">{r.aciklama}</span>
              </summary>
              <div className="mt-4">
                <RolFormu
                  rol={{ id: r.id, ad: r.ad, aciklama: r.aciklama ?? "", izinler: r.izinler }}
                  moduller={MODULLER}
                  eylemler={EYLEMLER}
                  saltOkunur={!duzenler || r.kod === "sahip"}
                />
              </div>
            </details>
          </Kart>
        ))}
        {duzenler && (
          <Kart className="p-5">
            <p className="mb-4 font-semibold">Yeni özel rol</p>
            <RolFormu rol={{ ad: "", aciklama: "", izinler: [] }} moduller={MODULLER} eylemler={EYLEMLER} />
          </Kart>
        )}
      </div>
    </>
  );
}
