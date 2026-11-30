import * as React from "react";
import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/* -------------------------------- Button -------------------------------- */

export const dugmeStili = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      tur: {
        ana: "bg-primary text-primary-foreground hover:opacity-90 shadow-sm",
        ikincil: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        cerceve: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        hayalet: "hover:bg-accent hover:text-accent-foreground",
        tehlike: "bg-destructive text-destructive-foreground hover:opacity-90",
        baglanti: "text-primary underline-offset-4 hover:underline",
      },
      boyut: {
        normal: "h-10 px-4 py-2",
        kucuk: "h-8 rounded-md px-3 text-xs",
        buyuk: "h-12 rounded-md px-6 text-base",
        ikon: "h-9 w-9",
      },
    },
    defaultVariants: { tur: "ana", boyut: "normal" },
  },
);

export type DugmeProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof dugmeStili>;

export function Dugme({ className, tur, boyut, ...p }: DugmeProps) {
  return <button className={cn(dugmeStili({ tur, boyut }), className)} {...p} />;
}

export function DugmeBaglanti({
  className,
  tur,
  boyut,
  ...p
}: React.ComponentProps<typeof Link> & VariantProps<typeof dugmeStili>) {
  return <Link className={cn(dugmeStili({ tur, boyut }), className)} {...p} />;
}

/* -------------------------------- Inputs -------------------------------- */

const girdiStili =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive";

export function Girdi({ className, ...p }: React.ComponentProps<"input">) {
  return <input className={cn(girdiStili, className)} {...p} />;
}

export function MetinAlani({ className, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(girdiStili, "min-h-20 h-auto", className)} {...p} />;
}

export function Secim({ className, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(girdiStili, "pr-8", className)} {...p}>
      {children}
    </select>
  );
}

export function Etiket({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-sm font-medium leading-none", className)} {...p} />;
}

/** Etiket + girdi + hata mesajı */
export function Alan({
  etiket,
  ad,
  hata,
  aciklama,
  children,
  className,
}: {
  etiket: string;
  ad?: string;
  hata?: string[] | string;
  aciklama?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const h = Array.isArray(hata) ? hata[0] : hata;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Etiket htmlFor={ad}>{etiket}</Etiket>
      {children}
      {aciklama && !h && <p className="text-xs text-muted-foreground">{aciklama}</p>}
      {h && <p className="text-xs text-destructive">{h}</p>}
    </div>
  );
}

/* --------------------------------- Card --------------------------------- */

export function Kart({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border bg-card text-card-foreground shadow-sm", className)} {...p} />;
}
export function KartBaslik({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1 p-5 pb-3", className)} {...p} />;
}
export function KartAdi({ className, ...p }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("font-semibold leading-none tracking-tight", className)} {...p} />;
}
export function KartAciklama({ className, ...p }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-sm text-muted-foreground", className)} {...p} />;
}
export function KartIcerik({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5 pt-0", className)} {...p} />;
}

/* --------------------------------- Badge --------------------------------- */

const rozetStili = cva("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium", {
  variants: {
    tur: {
      varsayilan: "border-transparent bg-primary/10 text-primary",
      gri: "border-transparent bg-muted text-muted-foreground",
      basari: "border-transparent bg-success/15 text-success",
      uyari: "border-transparent bg-warning/15 text-warning",
      tehlike: "border-transparent bg-destructive/15 text-destructive",
    },
  },
  defaultVariants: { tur: "varsayilan" },
});

export function Rozet({ className, tur, ...p }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof rozetStili>) {
  return <span className={cn(rozetStili({ tur }), className)} {...p} />;
}

/* --------------------------------- Table --------------------------------- */

export function Tablo({ className, ...p }: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="relative w-full overflow-x-auto rounded-lg border">
      <table className={cn("w-full caption-bottom text-sm", className)} {...p} />
    </div>
  );
}
export const TBaslik = (p: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <thead className="bg-muted/50 [&_tr]:border-b" {...p} />
);
export const TGovde = (p: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody className="[&_tr:last-child]:border-0" {...p} />
);
export const TSatir = ({ className, ...p }: React.HTMLAttributes<HTMLTableRowElement>) => (
  <tr className={cn("border-b transition-colors hover:bg-muted/40", className)} {...p} />
);
export const TB = ({ className, ...p }: React.ThHTMLAttributes<HTMLTableCellElement>) => (
  <th className={cn("h-10 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground whitespace-nowrap", className)} {...p} />
);
export const TH = ({ className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn("px-3 py-2.5 align-middle", className)} {...p} />
);

/* ------------------------------- Diğerleri ------------------------------- */

export function Uyari({
  tur = "bilgi",
  children,
  className,
}: {
  tur?: "bilgi" | "uyari" | "hata" | "basari";
  children: React.ReactNode;
  className?: string;
}) {
  const s = {
    bilgi: "border-primary/30 bg-primary/5",
    uyari: "border-warning/40 bg-warning/10",
    hata: "border-destructive/40 bg-destructive/10 text-destructive",
    basari: "border-success/40 bg-success/10",
  }[tur];
  return <div className={cn("rounded-lg border px-4 py-3 text-sm", s, className)}>{children}</div>;
}

export function SayfaBasligi({
  baslik,
  aciklama,
  children,
}: {
  baslik: string;
  aciklama?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{baslik}</h1>
        {aciklama && <p className="mt-1 text-sm text-muted-foreground">{aciklama}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2 yazdirma-gizle">{children}</div>}
    </div>
  );
}

export function BosDurum({ baslik, aciklama, children }: { baslik: string; aciklama?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-14 text-center">
      <p className="font-medium">{baslik}</p>
      {aciklama && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{aciklama}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export function Istatistik({
  etiket,
  deger,
  alt,
  className,
  ikon: Ikon,
  href,
}: {
  etiket: string;
  deger: string;
  alt?: string;
  className?: string;
  /** İsteğe bağlı simge (lucide-react) */
  ikon?: React.ComponentType<{ className?: string }>;
  /** Verilirse sağ üstte ilgili sayfaya giden ok düğmesi gösterilir */
  href?: string;
}) {
  return (
    <Kart className={cn("relative", className)}>
      <div className="p-5">
        <div className="flex items-center gap-3">
          {Ikon && (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border bg-primary/10 text-primary">
              <Ikon className="h-5 w-5" />
            </span>
          )}
          <p className="text-sm text-muted-foreground">{etiket}</p>
        </div>
        <p className={cn("font-semibold tabular-nums tracking-tight", Ikon ? "mt-4 text-3xl" : "mt-1 text-2xl")}>{deger}</p>
        {alt && <p className={cn("text-xs text-muted-foreground", Ikon ? "mt-3 border-t pt-3" : "mt-1")}>{alt}</p>}
      </div>
      {href && (
        <Link
          href={href}
          aria-label={`${etiket} ayrıntıları`}
          className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full border text-muted-foreground transition hover:bg-accent hover:text-foreground"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M7 17 17 7M8 7h9v9" />
          </svg>
        </Link>
      )}
    </Kart>
  );
}

export function Sayfalama({ sayfa, toplam, boyut, href }: { sayfa: number; toplam: number; boyut: number; href: (s: number) => string }) {
  const son = Math.max(1, Math.ceil(toplam / boyut));
  if (son <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
      <span>
        Toplam {toplam.toLocaleString("tr-TR")} kayıt · Sayfa {sayfa}/{son}
      </span>
      <div className="flex gap-2">
        {sayfa > 1 && (
          <DugmeBaglanti tur="cerceve" boyut="kucuk" href={href(sayfa - 1)}>
            Önceki
          </DugmeBaglanti>
        )}
        {sayfa < son && (
          <DugmeBaglanti tur="cerceve" boyut="kucuk" href={href(sayfa + 1)}>
            Sonraki
          </DugmeBaglanti>
        )}
      </div>
    </div>
  );
}
