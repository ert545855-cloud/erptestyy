import Link from "next/link";
import { desc, eq, isNull, or } from "drizzle-orm";
import { bildirimler } from "@/db/schema";
import { kiraciGetir, kiraciOku } from "@/modules/kiraci/baglam";
import { BosDurum, Kart, SayfaBasligi } from "@/components/ui";
import { OnayliIslem } from "@/components/istemci";
import { tarihSaatYazi } from "@/lib/tarih";
import { cn } from "@/lib/utils";
import { tumunuOkunduYap } from "./eylemler";

export const metadata = { title: "Bildirimler" };

export default async function Bildirimler({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  const liste = await kiraciOku(k, (tx) =>
    tx
      .select()
      .from(bildirimler)
      .where(or(isNull(bildirimler.kullaniciId), eq(bildirimler.kullaniciId, k.kullanici.id)))
      .orderBy(desc(bildirimler.createdAt))
      .limit(100),
  );
  return (
    <>
      <SayfaBasligi baslik="Bildirimler">
        {liste.some((b) => !b.okunduAt) && !k.saltOkunur && (
          <OnayliIslem eylem={tumunuOkunduYap}>Tümünü okundu işaretle</OnayliIslem>
        )}
      </SayfaBasligi>
      {liste.length === 0 ? (
        <BosDurum baslik="Bildirim yok" />
      ) : (
        <Kart className="divide-y">
          {liste.map((b) => (
            <div key={b.id} className={cn("flex gap-3 px-4 py-3", !b.okunduAt && "bg-primary/5")}>
              <span className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", b.okunduAt ? "bg-transparent" : "bg-primary")} />
              <div className="flex-1">
                <p className="font-medium">{b.baglanti ? <Link href={`${k.taban}${b.baglanti}`} className="hover:underline">{b.baslik}</Link> : b.baslik}</p>
                <p className="text-sm text-muted-foreground">{b.mesaj}</p>
              </div>
              <span className="whitespace-nowrap text-xs text-muted-foreground">{tarihSaatYazi(b.createdAt)}</span>
            </div>
          ))}
        </Kart>
      )}
    </>
  );
}
