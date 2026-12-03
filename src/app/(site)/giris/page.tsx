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
    <div className="giris-duzeni">
      <section className="giris-afisi" aria-label="Örnek mağaza">
        <div className="giris-afis-basligi"><span>Siparişten</span><br /><em>kargoya.</em></div>
        <Image unoptimized src="/ticaret/siparis.webp" alt="Sipariş fişi basan etiket yazıcısı ve gönderime hazır bir paket" width={1254} height={1254} priority />
        <Link href="/ornek-magaza" className="afis-etiket">Örnek mağazayı gez <ArrowUpRight size={18} aria-hidden /></Link>
      </section>
      <section className="giris-form-alani">
        <div>
          <h1 className="baslik">Paneline gir<span aria-hidden>.</span></h1>
          <p className="mt-3 text-muted-foreground">Mağazana, siparişlerine ve ERP paneline eriş.</p>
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
