import Link from "next/link";
import { genelAyarlar } from "@/lib/env";
import { TemaDugmesi } from "@/components/istemci";
import { DugmeBaglanti } from "@/components/ui";

export default function SiteYerlesimi({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 text-base font-bold tracking-tight">
            <img src="/icons/icon.svg" alt="" className="h-8 w-8" />
            {genelAyarlar.urunAdi}
          </Link>
          <nav className="flex items-center gap-1">
            <Link href="/#platform" className="hidden px-3 text-sm font-medium hover:text-primary md:block">Platform</Link>
            <Link href="/#fiyatlar" className="hidden px-3 text-sm text-muted-foreground hover:text-foreground sm:block">
              Fiyatlar
            </Link>
            <Link href="/#kurulum" className="hidden px-3 text-sm text-muted-foreground hover:text-foreground sm:block">
              Kurulum
            </Link>
            <TemaDugmesi />
            <DugmeBaglanti href="/giris" tur="hayalet" boyut="kucuk">
              Giriş
            </DugmeBaglanti>
            <DugmeBaglanti href="/kayit" boyut="kucuk">
              Başlayın
            </DugmeBaglanti>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t py-8 text-sm text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 sm:flex-row sm:justify-between">
          <span>© {new Date().getFullYear()} SwipeVerse · Tüm hakları saklıdır</span>
          <span className="flex gap-4">
            <Link href="/kvkk">KVKK Aydınlatma Metni</Link>
            <Link href="/kosullar">Kullanım Koşulları</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
