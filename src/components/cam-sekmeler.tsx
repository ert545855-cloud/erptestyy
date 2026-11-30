"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type Sekme = { anahtar: string; etiket: string; sayi?: number };

/**
 * Cam sekmeler: aktif sekmenin altında kayan, üstünden ışık vuran bir gösterge.
 * İçerikler sunucuda hazırlanıp `icerikler` ile verilir; geçiş istemcide anında olur.
 */
export function CamSekmeler({ sekmeler, icerikler, className }: { sekmeler: Sekme[]; icerikler: Record<string, React.ReactNode>; className?: string }) {
  const [aktif, setAktif] = useState(sekmeler[0]?.anahtar ?? "");
  const kap = useRef<HTMLDivElement>(null);
  const [gosterge, setGosterge] = useState<{ x: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const olc = () => {
      const el = kap.current?.querySelector<HTMLButtonElement>(`[data-sekme="${aktif}"]`);
      if (el) setGosterge({ x: el.offsetLeft, w: el.offsetWidth });
    };
    olc();
    window.addEventListener("resize", olc);
    return () => window.removeEventListener("resize", olc);
  }, [aktif]);

  const sec = (i: number) => {
    const s = sekmeler[(i + sekmeler.length) % sekmeler.length];
    if (s) {
      setAktif(s.anahtar);
      kap.current?.querySelector<HTMLButtonElement>(`[data-sekme="${s.anahtar}"]`)?.focus();
    }
  };

  return (
    <div className={className}>
      <div
        ref={kap}
        role="tablist"
        className="relative inline-flex max-w-full overflow-x-auto rounded-full border bg-background/30 p-1"
      >
        {gosterge && (
          <span
            aria-hidden
            className="absolute bottom-1 top-1 rounded-full border bg-card shadow-[inset_0_1px_0_var(--cam-cizgi,transparent)] transition-all duration-300 ease-out"
            style={{ left: gosterge.x, width: gosterge.w }}
          >
            {/* Lamba: aktif sekmenin üst kenarından süzülen ışık */}
            <span className="absolute -top-px left-1/2 h-px w-2/3 -translate-x-1/2 bg-primary shadow-[0_0_10px_2px_var(--primary)]" />
            <span className="absolute inset-x-2 top-0 h-4 rounded-full bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--primary)_35%,transparent),transparent_70%)]" />
          </span>
        )}
        {sekmeler.map((s, i) => {
          const secili = s.anahtar === aktif;
          return (
            <button
              key={s.anahtar}
              type="button"
              role="tab"
              data-sekme={s.anahtar}
              aria-selected={secili}
              tabIndex={secili ? 0 : -1}
              onClick={() => setAktif(s.anahtar)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") sec(i + 1);
                if (e.key === "ArrowLeft") sec(i - 1);
              }}
              className={cn(
                "relative z-10 flex shrink-0 items-center gap-2 rounded-full px-4 py-1.5 text-sm transition-colors",
                secili ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s.etiket}
              {s.sayi !== undefined && (
                <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", secili ? "bg-primary/20 text-primary" : "bg-muted")}>{s.sayi}</span>
              )}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" className="mt-4">
        {icerikler[aktif]}
      </div>
    </div>
  );
}
