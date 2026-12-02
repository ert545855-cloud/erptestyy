import { izinVar, kiraciGetir, paketteVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { SECILEBILIR_MODULLER, type SecilebilirModul } from "@/modules/kurulum/moduller";
import type { Modul } from "@/modules/yetki/izinler";
import { Kart, SayfaBasligi, Uyari } from "@/components/ui";
import { ModulFormu } from "./form";

export const metadata = { title: "Modüller" };

export default async function Moduller({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ modul?: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ayarlar");
  const s = await searchParams;
  const moduller = SECILEBILIR_MODULLER.map((m) => ({ ...m, pakette: paketteVar(k, m.kod as Modul) }));
  const secili = moduller.filter((m) => m.pakette && (!k.firmaModulleri || k.firmaModulleri.has(m.kod))).map((m) => m.kod as SecilebilirModul);
  const istenen = SECILEBILIR_MODULLER.find((m) => m.kod === s.modul);
  return (
    <>
      <SayfaBasligi baslik="Modüller" aciklama="Kullanmadığınız özellikleri kapatın; menüde ve ana sayfada görünmezler. Kapatmak veri silmez, tekrar açınca her şey yerinde olur." />
      {istenen && (
        <Uyari tur="uyari" className="mb-4">
          &quot;{istenen.ad}&quot; firmanızda kapalı. Kullanmak için aşağıdan açıp kaydedin.
        </Uyari>
      )}
      <Kart className="max-w-4xl p-5">
        <ModulFormu moduller={moduller} baslangic={secili} saltOkunur={k.saltOkunur || !izinVar(k, "ayarlar", "duzenle")} />
      </Kart>
    </>
  );
}
