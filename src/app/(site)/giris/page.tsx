import type { Metadata } from "next";
import Link from "next/link";
import { GirisFormu } from "@/components/giris-formu";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { firmalarim } from "./eylemler";

export const metadata: Metadata = { title: "Giriş" };

export default async function GirisSayfasi({ searchParams }: { searchParams: Promise<{ donus?: string }> }) {
  const { donus } = await searchParams;
  // Açık yönlendirmeyi engelle: yalnızca site içi göreli yol
  const hedef = donus && donus.startsWith("/") && !donus.startsWith("//") ? donus : undefined;
  return (
    <div className="sport-login">
      <section className="sport-login-visual" aria-label="Tempo Spor örnek mağazası">
        <Image src="/spor/kosu.webp" alt="" fill priority sizes="(min-width: 900px) 54vw, 100vw" />
        <div className="sport-login-caption">
          <p className="sport-collection">Tempo Spor</p>
          <Link href="/ornek-magaza" className="sport-demo">Örnek mağazayı gez <ArrowUpRight size={17} aria-hidden /></Link>
        </div>
      </section>
      <section className="sport-form">
        <div>
          <h1 className="baslik">Paneline gir<span aria-hidden>.</span></h1>
          <p className="mt-3 text-muted-foreground">Mağazanı yönetmek için hesabına giriş yap.</p>
          <div className="mt-8">
            <GirisFormu firmalariGetir={firmalarim} hedef={hedef} />
          </div>
          <p className="mt-7 border-t pt-5 text-sm text-muted-foreground">
            İlk kez mi buradasın?{" "}
            <Link href="/kayit" className="font-semibold text-foreground underline underline-offset-4">Mağazanı kur</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
