import type { Metadata } from "next";
import Link from "next/link";
import { Kart } from "@/components/ui";
import { GirisFormu } from "@/components/giris-formu";
import { firmalarim } from "./eylemler";

export const metadata: Metadata = { title: "Giriş" };

export default async function GirisSayfasi({ searchParams }: { searchParams: Promise<{ donus?: string }> }) {
  const { donus } = await searchParams;
  // Açık yönlendirmeyi engelle: yalnızca site içi göreli yol
  const hedef = donus && donus.startsWith("/") && !donus.startsWith("//") ? donus : undefined;
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="mb-6 text-center text-2xl font-semibold">Hesabınıza giriş yapın</h1>
      <Kart className="p-6">
        <GirisFormu firmalariGetir={firmalarim} hedef={hedef} />
      </Kart>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Hesabınız yok mu? <Link href="/kayit" className="text-primary">14 gün ücretsiz deneyin</Link>
      </p>
    </div>
  );
}
