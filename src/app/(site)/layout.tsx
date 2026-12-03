import Link from "next/link";
import { genelAyarlar } from "@/lib/env";
import { TemaDugmesi } from "@/components/istemci";
import "./site.css";

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#0e1a32" />
      <path d="M16 5l3.2 7.8L27 16l-7.8 3.2L16 27l-3.2-7.8L5 16l7.8-3.2z" fill="#ff825c" />
      <circle cx="16" cy="16" r="3.2" fill="#ffffff" />
    </svg>
  );
}

export default function SiteYerlesimi({ children }: { children: React.ReactNode }) {
  return (
    <div className="site flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-[color:var(--border)] bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
          <Link href="/" className="baslik mr-auto flex items-center gap-2 text-lg font-bold">
            <Logo />
            {genelAyarlar.urunAdi.replace(/ ERP$/, "")}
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
            <Logo /> © {new Date().getFullYear()} SwipeVerse. Tüm hakları saklıdır.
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
