import { redirect } from "next/navigation";
import { izinVar, kiraciGetir, paketteVar } from "@/modules/kiraci/baglam";
import { SECILEBILIR_MODULLER, SEKTOR_SABLONLARI } from "@/modules/kurulum/moduller";
import { VARSAYILAN_ARIZA_KATEGORILERI } from "@/modules/kurulum/servis";
import type { Modul } from "@/modules/yetki/izinler";
import { KurulumFormu } from "./kurulum-formu";

export const metadata = { title: "Kurulum" };

export default async function Kurulum({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  if (k.odemeBekliyor) redirect(`${k.taban}/abonelik`);
  if (k.kurulumTamam) redirect(`${k.taban}/`);

  if (!izinVar(k, "ayarlar", "duzenle")) {
    return (
      <div className="grid min-h-dvh place-items-center px-4 text-center">
        <div className="max-w-md">
          <h1 className="text-2xl font-semibold">Sistem kuruluyor</h1>
          <p className="mt-2 text-muted-foreground">
            {k.firma.ad} hesabının kurulumunu firma sahibi ya da yöneticisi tamamlayınca paneliniz açılacak.
          </p>
        </div>
      </div>
    );
  }

  const moduller = SECILEBILIR_MODULLER.map((m) => ({ ...m, pakette: paketteVar(k, m.kod as Modul) }));
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <p className="text-sm font-medium text-primary">{k.firma.ad} · {k.paket.ad} paketi</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Sisteminizi kurun</h1>
      <p className="mt-2 text-muted-foreground">
        İşinize uygun özellikleri seçin; seçmedikleriniz menüde ve ana sayfada görünmez. Seçiminizi daha sonra Ayarlar → Modüller&apos;den
        değiştirebilirsiniz, verileriniz silinmez.
      </p>
      <KurulumFormu sablonlar={SEKTOR_SABLONLARI} moduller={moduller} varsayilanKategoriler={VARSAYILAN_ARIZA_KATEGORILERI} />
    </div>
  );
}
