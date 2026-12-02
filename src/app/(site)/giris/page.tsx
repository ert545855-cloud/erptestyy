import type { Metadata } from "next";
import Link from "next/link";
import { GirisFormu } from "@/components/giris-formu";
import { GunOzeti, Tabak } from "../gorseller";
import { firmalarim } from "./eylemler";

export const metadata: Metadata = { title: "Giriş" };

export default async function GirisSayfasi({ searchParams }: { searchParams: Promise<{ donus?: string }> }) {
  const { donus } = await searchParams;
  // Açık yönlendirmeyi engelle: yalnızca site içi göreli yol
  const hedef = donus && donus.startsWith("/") && !donus.startsWith("//") ? donus : undefined;
  return (
    <div className="grid min-h-[calc(100dvh-4rem)] lg:grid-cols-2">
      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <h1 className="baslik text-4xl font-extrabold">Tekrar hoş geldin</h1>
          <p className="mt-2 text-muted-foreground">Mağazana ve paneline e-posta adresinle gir.</p>
          <div className="mt-8">
            <GirisFormu firmalariGetir={firmalarim} hedef={hedef} />
          </div>
          <p className="mt-8 text-sm text-muted-foreground">
            Henüz hesabın yok mu?{" "}
            <Link href="/kayit" className="font-semibold text-foreground underline decoration-[color:var(--safran)] decoration-2 underline-offset-4">
              Mağazanı kur
            </Link>
          </p>
        </div>
      </div>
      <aside className="cini relative hidden items-center justify-center overflow-hidden p-12 lg:flex">
        <Tabak className="absolute -right-24 -top-24 h-96 w-96 opacity-90" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1c1f4a] via-[#1c1f4a]/40 to-transparent" />
        <div className="relative">
          <GunOzeti />
          <p className="baslik mt-8 max-w-sm text-2xl font-bold leading-snug text-white">Sabah kahveni içerken dünün siparişleri faturalanmış, kargoya verilmiş olur.</p>
        </div>
      </aside>
    </div>
  );
}
