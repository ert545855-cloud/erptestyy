import { notFound } from "next/navigation";
import { firmaBul, tabanYol } from "@/modules/kiraci/baglam";
import { GirisFormu } from "@/components/giris-formu";
import { Kart } from "@/components/ui";
import { temaCss } from "@/lib/tema";

export const metadata = { title: "Giriş" };

export default async function FirmaGiris({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{ donus?: string }>;
}) {
  const { firma } = await params;
  const { donus } = await searchParams;
  const f = await firmaBul(firma);
  if (!f) notFound();
  const taban = tabanYol(firma);
  // Açık yönlendirme engeli: yalnızca aynı site içi göreli yol
  const guvenliDonus = donus && donus.startsWith("/") && !donus.startsWith("//") ? donus.replace(/^\/f\/[^/]+/, "") : "/";
  return (
    <div className="grid min-h-dvh place-items-center bg-muted/30 px-4">
      <style dangerouslySetInnerHTML={{ __html: temaCss(f.tema ?? {}) }} />
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2">
          {f.tema?.logoUrl || f.logoUrl ? (
            <img src={f.tema?.logoUrl ?? f.logoUrl!} alt="" className="h-12 object-contain" />
          ) : (
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-primary text-xl font-bold text-primary-foreground">
              {f.ad.charAt(0).toLocaleUpperCase("tr-TR")}
            </span>
          )}
          <h1 className="text-xl font-semibold">{f.ad}</h1>
        </div>
        <Kart className="p-6">
          <GirisFormu hedef={`${taban}${guvenliDonus}`} sifreSifirlamaYolu={`${taban}/sifremi-unuttum`} />
        </Kart>
      </div>
    </div>
  );
}
