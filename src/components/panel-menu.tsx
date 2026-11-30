"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Boxes,
  Users,
  FileText,
  ShoppingCart,
  Wallet,
  BarChart3,
  Puzzle,
  Settings,
  CreditCard,
  Bell,
  Menu,
  X,
  LogOut,
  Warehouse,
  ShoppingBag,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { authClient } from "@/lib/auth-client";
import { TemaDugmesi } from "./istemci";

const IKONLAR = {
  panel: LayoutDashboard,
  urunler: Boxes,
  stok: Warehouse,
  cariler: Users,
  satis: FileText,
  alis: ShoppingBag,
  pos: ShoppingCart,
  kasa: Wallet,
  raporlar: BarChart3,
  eklentiler: Puzzle,
  ayarlar: Settings,
  abonelik: CreditCard,
  bildirimler: Bell,
} as const;

export type MenuOgesi = { etiket: string; yol: string; ikon: keyof typeof IKONLAR; rozet?: number };

export function PanelMenu({
  ogeler,
  taban,
  firmaAdi,
  logoUrl,
  kullaniciAdi,
  rol,
  children,
  ustBant,
}: {
  ogeler: MenuOgesi[];
  taban: string;
  firmaAdi: string;
  logoUrl?: string | null;
  kullaniciAdi: string;
  rol: string;
  children: React.ReactNode;
  ustBant?: React.ReactNode;
}) {
  const [acik, setAcik] = useState(false);
  const yol = usePathname();
  // Sayfa yolu: subdomain modunda /f/slug/... olarak gelir; tabanı ve /f/slug önekini at
  const goreli = yol.replace(/^\/f\/[^/]+/, "") || "/";

  const menu = (
    <nav className="flex flex-col gap-0.5 p-3">
      {ogeler.map((o) => {
        const Ikon = IKONLAR[o.ikon];
        const aktif = o.yol === "/" ? goreli === "/" : goreli === o.yol || goreli.startsWith(`${o.yol}/`) || goreli.startsWith(`${o.yol}?`);
        return (
          <Link
            key={o.yol + o.etiket}
            href={`${taban}${o.yol}`}
            onClick={() => setAcik(false)}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
              aktif ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Ikon className="h-4 w-4" />
            <span className="flex-1">{o.etiket}</span>
            {!!o.rozet && (
              <span className={cn("rounded-full px-1.5 text-xs", aktif ? "bg-primary-foreground/20" : "bg-primary/15 text-primary")}>
                {o.rozet}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const marka = (
    <Link href={`${taban}/`} className="flex h-16 items-center gap-2 border-b px-5 font-semibold">
      {logoUrl ? (
        <img src={logoUrl} alt="" className="h-8 max-w-32 object-contain" />
      ) : (
        <span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-primary-foreground">
          {firmaAdi.charAt(0).toLocaleUpperCase("tr-TR")}
        </span>
      )}
      <span className="truncate">{firmaAdi}</span>
    </Link>
  );

  const alt = (
    <div className="mt-auto border-t p-3">
      <div className="flex items-center gap-2 px-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{kullaniciAdi}</p>
          <p className="truncate text-xs text-muted-foreground">{rol}</p>
        </div>
        <TemaDugmesi />
        <button
          type="button"
          title="Çıkış"
          aria-label="Çıkış"
          className="rounded-md p-2 text-muted-foreground hover:bg-accent"
          onClick={async () => {
            await authClient.signOut();
            window.location.href = `${taban}/giris`;
          }}
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-sidebar lg:flex yazdirma-gizle">
        {marka}
        <div className="flex-1 overflow-y-auto">{menu}</div>
        {alt}
      </aside>

      {acik && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setAcik(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-background shadow-xl">
            <div className="flex items-center justify-between pr-3">
              {marka}
              <button onClick={() => setAcik(false)} aria-label="Menüyü kapat" className="p-2">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{menu}</div>
            {alt}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur lg:hidden yazdirma-gizle">
          <button onClick={() => setAcik(true)} aria-label="Menüyü aç" className="-ml-1 p-1">
            <Menu className="h-5 w-5" />
          </button>
          <span className="truncate font-semibold">{firmaAdi}</span>
        </header>
        {ustBant}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
