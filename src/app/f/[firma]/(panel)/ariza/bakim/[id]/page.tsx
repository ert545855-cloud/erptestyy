import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { bakimPlanlari } from "@/db/schema";
import { izinVar, kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { secenekler, trGunu } from "@/modules/ariza/servis";
import { Kart, SayfaBasligi } from "@/components/ui";
import { OnayliIslem } from "@/components/istemci";
import { bakimPlanSilEylemi } from "../../eylemler";
import { BakimFormu } from "../bakim-formu";

export const metadata = { title: "Bakım planı" };

export default async function BakimPlani({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "ariza", "duzenle");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [p, s] = await kiraciOku(k, async (tx) => [(await tx.select().from(bakimPlanlari).where(eq(bakimPlanlari.id, id)))[0], await secenekler(tx)] as const);
  if (!p) notFound();
  return (
    <>
      <SayfaBasligi baslik={p.ad}>
        {izinVar(k, "ariza", "sil") && !k.saltOkunur && (
          <OnayliIslem eylem={bakimPlanSilEylemi} gizliAlanlar={{ id: p.id, taban: k.taban }} tur="hayalet" onayMetni="Plan silinsin mi? Açılmış iş emirleri silinmez.">
            Sil
          </OnayliIslem>
        )}
      </SayfaBasligi>
      <Kart className="max-w-3xl p-5">
        <BakimFormu
          taban={k.taban}
          s={s}
          v={{ ...p, sonrakiTarih: trGunu(p.sonrakiTarih), kontrolListesi: p.kontrolListesi.map((m) => m.madde).join("\n") }}
        />
      </Kart>
    </>
  );
}
