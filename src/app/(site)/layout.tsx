import Link from "next/link";
import Image from "next/image";
import { genelAyarlar } from "@/lib/env";
import { TemaDugmesi } from "@/components/istemci";
import "./site.css";

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Image
      src="/dukian-wordmark.png"
      alt="dükian.com"
      width={1484}
      height={382}
      unoptimized
      priority={!compact}
      className={`block w-auto shrink-0 object-contain dark:invert ${compact ? "h-7" : "h-9"}`}
    />
  );
}

export default function SiteYerlesimi({ children }: { children: React.ReactNode }) {
  return (
    <div className="site flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-[color:var(--border)] bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
          <Link href="/" className="baslik mr-auto flex items-center gap-2 text-lg font-bold">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 text-sm md:flex">
            <Link href="/#nasil" className="rounded-md px-3 py-2 text-muted-foreground hover:text-foreground">
              Nasıl çalışır
            </Link>
            <Link href="/#fiyatlar" className="rounded-md px-3 py-2 text-muted-foreground hover:text-foreground">
              Fiyatlar
            </Link>
          </nav>
          <TemaDugmesi />
          <Link href="/giris" className="rounded-md px-3 py-2 text-sm font-medium hover:bg-accent">
            Giriş yap
          </Link>
          <Link
            href="/kayit"
            className="hidden rounded-full bg-[color:var(--safran)] px-4 py-2 text-sm font-semibold text-[#0e1a32] transition hover:brightness-105 sm:inline-block"
          >
            Mağazanı kur
          </Link>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-[color:var(--border)] py-10 text-sm text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2">
            <Logo compact /> © {new Date().getFullYear()} Dükian. Tüm hakları saklıdır.
          </span>
          <span className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/kvkk" className="hover:text-foreground">
              KVKK Aydınlatma Metni
            </Link>
            <Link href="/kosullar" className="hover:text-foreground">
              Kullanım Koşulları
            </Link>
            <a href="mailto:info@swipeverse.net" className="hover:text-foreground">
              info@swipeverse.net
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
