"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PanelGeri } from "./panel-geri";
import { usePathname } from "next/navigation";
import {
  Star, TrendingUp,
  PackageCheck,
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
  Search,
  Globe,
  Store,
  ShieldCheck,
  Sparkles, Wrench, CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";
import { authClient } from "@/lib/auth-client";
import { TemaDugmesi } from "./istemci";
import { KomutPaleti, type KomutOgesi } from "./komut-paleti";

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
  web: Globe,
  eticaret: Store,
  analiz: TrendingUp,
  hazirlik: PackageCheck,
  asistan: Sparkles,
  admin: ShieldCheck,
  ariza: Wrench,
  bakim: CalendarClock,
} as const;

/** mutlak: yol firma tabanına eklenmez (ör. süper admin paneli) */
export type MenuOgesi = { etiket: string; yol: string; ikon: keyof typeof IKONLAR; rozet?: number; mutlak?: boolean };

export function PanelMenu({
  ogeler,
  taban,
  tercihAnahtari,
  firmaAdi,
  logoUrl,
  kullaniciAdi,
  rol,
  children,
  ustBant,
  cam = false,
  hizliIslemler = [],
}: {
  ogeler: MenuOgesi[];
  taban: string;
  tercihAnahtari?: string;
  firmaAdi: string;
  logoUrl?: string | null;
  kullaniciAdi: string;
  rol: string;
  children: React.ReactNode;
  ustBant?: React.ReactNode;
  /** Cam görünümü: yüzen kenar menü, Apple tarzı üst çubuk ve komut paleti */
  cam?: boolean;
  /** Komut paletindeki hızlı işlemler (yetkiye göre sunucuda süzülür) */
  hizliIslemler?: { etiket: string; yol: string }[];
}) {
  const [acik, setAcik] = useState(false);
  const cekmece = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!acik) return;
    const pencere = cekmece.current;
    pencere?.showModal();
    const eski = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const genis = window.matchMedia("(min-width: 64rem)");
    const kapat = () => { if (genis.matches) setAcik(false); };
    genis.addEventListener("change", kapat);
    return () => {
      pencere?.close();
      document.body.style.overflow = eski;
      genis.removeEventListener("change", kapat);
    };
  }, [acik]);
  const [paletAcik, setPaletAcik] = useState(false);
  const [ince, setInce] = useState(false);
  useEffect(() => {
    if (!cam) return;
    const dinle = () => setInce(window.scrollY > 12);
    dinle();
    window.addEventListener("scroll", dinle, { passive: true });
    return () => window.removeEventListener("scroll", dinle);
  }, [cam]);
  const yol = usePathname();
  // Sayfa yolu: subdomain modunda /f/slug/... olarak gelir; tabanı ve /f/slug önekini at
  const goreli = yol.replace(/^\/f\/[^/]+/, "") || "/";

  // Birden çok öğe eşleşirse (/eklentiler ve /eklentiler/kanal/trendyol) en uzun yol aktif sayılır
  const eslesir = (y: string) => (y === "/" ? goreli === "/" : goreli === y || goreli.startsWith(`${y}/`) || goreli.startsWith(`${y}?`));
  const aktifYol = ogeler.map((o) => o.yol).filter(eslesir).sort((a, b) => b.length - a.length)[0];
  const bolumler = [
    { ad: "Çalışma alanı", ikonlar: ["panel", "pos", "eticaret", "hazirlik", "satis", "alis"] },
    { ad: "Operasyon", ikonlar: ["urunler", "stok", "cariler", "kasa", "ariza", "bakim", "web"] },
    { ad: "Raporlama ve yönetim", ikonlar: ["raporlar", "analiz", "asistan", "bildirimler", "eklentiler", "ayarlar", "abonelik", "admin"] },
  ];
  const [favoriler,setFavoriler] = useState<string[]>([]);
  useEffect(() => {
    try {
      const value = tercihAnahtari && JSON.parse(localStorage.getItem(tercihAnahtari) || "[]");
      setFavoriler(Array.isArray(value) ? value.filter((v):v is string=>typeof v==="string") : []);
    } catch { setFavoriler([]); }
  },[tercihAnahtari]);
  function favoriDegistir(yol:string) {
    const yeni = favoriler.includes(yol) ? favoriler.filter(v=>v!==yol) : [...favoriler,yol];
    setFavoriler(yeni);
    if (tercihAnahtari) try { localStorage.setItem(tercihAnahtari,JSON.stringify(yeni)); } catch {}
  }
  const sabitlenenler=ogeler.filter(o=>favoriler.includes(o.yol));
  const menu = (
    <nav className="flex flex-col gap-0.5 p-3">
      {tercihAnahtari && <div className="mb-3 rounded-xl border bg-background/60 p-2">
        <p className="px-1 text-xs font-semibold text-muted-foreground">Favorilerim</p>
        {sabitlenenler.map(o=><Link onClick={()=>setAcik(false)} key={o.yol} href={o.mutlak ? o.yol : taban+o.yol} className="mt-1 block rounded-lg px-2 py-2 text-sm font-medium hover:bg-accent">{o.etiket}</Link>)}
        {aktifYol && <button type="button" onClick={()=>favoriDegistir(aktifYol)} aria-pressed={favoriler.includes(aktifYol)}
          className="mt-1 flex w-full items-center gap-2 rounded-lg p-2 text-xs hover:bg-accent"><Star size={15} fill={favoriler.includes(aktifYol)?"currentColor":"none"}/>{favoriler.includes(aktifYol)?"Bu bölümü kaldır":"Bu bölümü sabitle"}</button>}
      </div>}
      {bolumler.map((bolum) => {
        const satirlar = ogeler.filter(o => bolum.ikonlar.includes(o.ikon));
        if (!satirlar.length) return null;
        return <div key={bolum.ad} className="mb-3">
          <p className="mb-1 px-3 text-xs font-semibold text-muted-foreground">{bolum.ad}</p>
          {satirlar.map((o) => {
            const Ikon = IKONLAR[o.ikon];
            const aktif = o.yol === aktifYol;
            return (
              <Link
                key={o.yol + o.etiket}
                href={o.mutlak ? o.yol : `${taban}${o.yol}`}
                onClick={() => setAcik(false)}
                aria-current={aktif ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-3 px-3 py-2 text-sm transition-colors",
                  cam ? "rounded-xl" : "rounded-md",
                  aktif
                    ? cam
                      ? "bg-primary/15 font-medium text-foreground shadow-[inset_0_1px_0_var(--cam-cizgi)]"
                      : "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {cam && aktif && (
                  // Aktif öğeyi işaretleyen ışık şeridi
                  <span aria-hidden className="absolute -left-3 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary shadow-[0_0_14px_2px_var(--primary)]" />
                )}
                <Ikon className={cn("h-4 w-4", cam && aktif && "text-primary")} />
                <span className="flex-1">{o.etiket}</span>
                {!!o.rozet && (
                  <span className={cn("rounded-full px-1.5 text-xs", aktif && !cam ? "bg-primary-foreground/20" : "bg-primary/15 text-primary")}>
                    {o.rozet}
                  </span>
                )}
              </Link>
            );
          })}</div>;
      })}
    </nav>
  );

  const marka = (
    <Link href={`${taban}/`} onClick={() => setAcik(false)} className={cn("flex h-16 items-center gap-2 px-5 font-semibold", !cam && "border-b")}>
      {logoUrl ? (
        <img src={logoUrl} alt="" className="h-8 max-w-32 object-contain" />
      ) : (
        <span className={cn("grid h-8 w-8 place-items-center bg-primary text-primary-foreground", cam ? "rounded-xl shadow-[0_0_18px_-2px_var(--primary)]" : "rounded-md")}>
          {firmaAdi.charAt(0).toLocaleUpperCase("tr-TR")}
        </span>
      )}
      <span className="truncate">{firmaAdi}</span>
    </Link>
  );

  const alt = (
    <div className={cn("mt-auto p-3", cam ? "m-2 rounded-2xl border bg-card/40" : "border-t")}>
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

  const bildirim = ogeler.find((o) => o.ikon === "bildirimler");
  const komutlar: KomutOgesi[] = [
    ...hizliIslemler.map((h) => ({ etiket: h.etiket, yol: `${taban}${h.yol}`, grup: "Hızlı işlemler" })),
    ...ogeler.map((o) => ({ etiket: o.etiket, yol: o.mutlak ? o.yol : `${taban}${o.yol}`, grup: "Sayfalar" })),
  ];

  const mobilYollar = ["/", "/siparis-masasi", "/urunler", "/magaza"];
  const mobilSekmeler = mobilYollar.flatMap(y => ogeler.filter(o => o.yol === y));
  const mobilCubuk = (
    <nav aria-label="Mobil hızlı gezinme" className="sticky bottom-0 z-20 mt-auto flex border-t bg-card pb-[env(safe-area-inset-bottom)] shadow-sm lg:hidden yazdirma-gizle">
      {mobilSekmeler.map(o => {
        const Ikon = IKONLAR[o.ikon];
        const secili = aktifYol === o.yol;
        return <Link key={o.yol} href={taban + o.yol} aria-current={secili ? "page" : undefined}
          className={cn("flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs",secili ? "font-bold text-primary" : "text-muted-foreground")}>
          <Ikon size={18}/>{o.yol === "/siparis-masasi" ? "Siparişler" : o.etiket}
        </Link>;
      })}
      <button onClick={()=>setAcik(true)} className="flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs"><Menu size={18}/>Menü</button>
    </nav>
  );

  const mobilMenu = acik && (
    <dialog ref={cekmece} aria-label="Panel menüsü" onCancel={() => setAcik(false)}
      onClick={(e) => { if (e.target === e.currentTarget) setAcik(false); }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent text-foreground backdrop:bg-black/45">
      <aside className="flex h-full w-72 max-w-[90vw] flex-col border-r bg-card shadow-xl">
        <div className="flex items-center justify-between pr-3">
          {marka}
          <button onClick={() => setAcik(false)} aria-label="Menüyü kapat" className="p-2">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{menu}</div>
        {alt}
      </aside>
    </dialog>
  );

  if (cam) {
    return (
      <div className="flex min-h-dvh gap-3 lg:p-3">
        <aside className="sticky top-3 hidden h-[calc(100dvh-1.5rem)] w-64 shrink-0 flex-col overflow-hidden rounded-3xl border bg-sidebar lg:flex yazdirma-gizle">
          {marka}
          <div className="flex-1 overflow-y-auto">{menu}</div>
          {alt}
        </aside>
        {mobilMenu}
        <KomutPaleti ogeler={komutlar} acik={paletAcik} setAcik={setPaletAcik} />

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Apple tarzı yüzen üst çubuk: kaydırınca incelir */}
          <div className="sticky top-2 z-30 px-2 pt-2 lg:top-3 lg:px-0 lg:pt-0 yazdirma-gizle">
            <header
              className={cn(
                "cam-yuzey mx-auto flex items-center gap-2 rounded-full border px-2 transition-all duration-300",
                ince ? "h-12 max-w-3xl bg-popover shadow-lg" : "h-14 max-w-full bg-card",
              )}
            >
              <button onClick={() => setAcik(true)} aria-label="Menüyü aç" className="rounded-full p-2 hover:bg-accent lg:hidden">
                <Menu className="h-5 w-5" />
              </button>
              <PanelGeri taban={taban} /><span className="truncate pl-1 font-semibold lg:hidden">{firmaAdi}</span>
              <button
                type="button"
                onClick={() => setPaletAcik(true)}
                className="ml-auto flex h-9 items-center gap-2 rounded-full border bg-background/40 px-3 text-sm text-muted-foreground transition hover:text-foreground lg:ml-1 lg:w-72"
                aria-label="Ara (Ctrl+K)"
              >
                <Search className="h-4 w-4" />
                <span className="hidden flex-1 text-left lg:inline">Ara veya git…</span>
                <kbd className="hidden rounded border px-1.5 text-[10px] lg:inline">Ctrl K</kbd>
              </button>
              <div className="flex items-center gap-1 lg:ml-auto">
                {bildirim && (
                  <Link href={`${taban}${bildirim.yol}`} className="relative rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Bildirimler">
                    <Bell className="h-5 w-5" />
                    {!!bildirim.rozet && (
                      <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary shadow-[0_0_8px_var(--primary)]" />
                    )}
                  </Link>
                )}
                <TemaDugmesi />
                <span
                  className="ml-1 grid h-9 w-9 place-items-center rounded-full border bg-primary/15 text-sm font-semibold text-primary"
                  title={`${kullaniciAdi} · ${rol}`}
                >
                  {kullaniciAdi.charAt(0).toLocaleUpperCase("tr-TR")}
                </span>
              </div>
            </header>
          </div>
          {ustBant && <div className="mt-3 overflow-hidden rounded-2xl border px-2 lg:mx-0">{ustBant}</div>}
          <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:px-3">{children}</main>
          {mobilCubuk}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-sidebar lg:flex yazdirma-gizle">
        {marka}
        <div className="flex-1 overflow-y-auto">{menu}</div>
        {alt}
      </aside>

      {mobilMenu}
      <KomutPaleti ogeler={komutlar} acik={paletAcik} setAcik={setPaletAcik} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur yazdirma-gizle">
          <button onClick={() => setAcik(true)} aria-label="Menüyü aç" className="-ml-1 p-2 lg:hidden">
            <Menu className="h-5 w-5" />
          </button>
          <PanelGeri taban={taban} /><span className="truncate font-semibold">{ogeler.find(o => o.yol === aktifYol)?.etiket ?? firmaAdi}</span>
          <button type="button" onClick={() => setPaletAcik(true)} className="ml-auto flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm"><Search size={16} /> Panelde ara</button>
        </header>
        {ustBant}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
          {mobilCubuk}
      </div>
    </div>
  );
}
