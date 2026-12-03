import { notFound } from "next/navigation";
import { firmaBul, tabanYol } from "@/modules/kiraci/baglam";
import { GirisFormu } from "@/components/giris-formu";
import { HesapEkrani } from "@/components/tanitim/hesap-ekrani";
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
  const guvenliDonus = donus && donus.startsWith("/") && !donus.startsWith("//") && !donus.includes("\\") ? donus.replace(/^\/f\/[^/]+/, "") : "/";
  return (
    <div className="grid min-h-dvh content-center">
      <style dangerouslySetInnerHTML={{ __html: temaCss(f.tema ?? {}) }} />
      <HesapEkrani baslik={f.ad} aciklama="İşletme panelinize giriş yapın."
        logo={f.tema?.logoUrl || f.logoUrl
          ? <img src={f.tema?.logoUrl ?? f.logoUrl!} alt="" className="mb-5 h-12 max-w-full object-contain object-left" />
          : undefined}>
        <GirisFormu hedef={`${taban}${guvenliDonus}`} sifreSifirlamaYolu={`${taban}/sifremi-unuttum`} />
      </HesapEkrani>
    </div>
  );
}
