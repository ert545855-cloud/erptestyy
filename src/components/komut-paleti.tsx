"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export type KomutOgesi = { etiket: string; yol: string; grup: string };

/** Türkçe büyük/küçük harf ve aksan duyarsız arama anahtarı */
function anahtar(s: string): string {
  return s
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/**
 * ⌘K / Ctrl+K ile açılan cam komut paleti: menü sayfaları ve hızlı işlemler arasında
 * klavyeyle gezinme (↑ ↓ Enter, Esc).
 */
export function KomutPaleti({ ogeler, acik, setAcik }: { ogeler: KomutOgesi[]; acik: boolean; setAcik: (v: boolean) => void }) {
  const [sorgu, setSorgu] = useState("");
  const [secili, setSecili] = useState(0);
  const girdi = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const dinle = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAcik(!acik);
      }
    };
    window.addEventListener("keydown", dinle);
    return () => window.removeEventListener("keydown", dinle);
  }, [acik, setAcik]);

  useEffect(() => {
    if (acik) {
      setSorgu("");
      setSecili(0);
      requestAnimationFrame(() => girdi.current?.focus());
    }
  }, [acik]);

  const sonuc = useMemo(() => {
    const q = anahtar(sorgu.trim());
    if (!q) return ogeler;
    const liste=ogeler.filter(o=>anahtar(o.etiket).includes(q));
    const masa=ogeler.find(o=>o.yol.endsWith("/siparis-masasi"));
    if(masa) liste.push({grup:"Siparişler",etiket:"Siparişlerde ara · "+sorgu,yol:masa.yol+"?ara="+encodeURIComponent(sorgu.trim())});
    return liste;
  }, [ogeler, sorgu]);

  if (!acik) return null;

  const git = (o?: KomutOgesi) => {
    if (!o) return;
    setAcik(false);
    router.push(o.yol);
  };

  let sonGrup = "";
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Komut paleti">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setAcik(false)} />
      <div className="cam-yuzey relative w-full max-w-lg overflow-hidden rounded-2xl border bg-popover shadow-2xl">
        <div className="flex items-center gap-3 border-b px-4">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            ref={girdi}
            value={sorgu}
            onChange={(e) => {
              setSorgu(e.target.value);
              setSecili(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSecili((s) => Math.min(sonuc.length - 1, s + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSecili((s) => Math.max(0, s - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                git(sonuc[secili]);
              } else if (e.key === "Escape") {
                setAcik(false);
              }
            }}
            placeholder="Sipariş, takip no veya sayfa ara…"
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            aria-label="Ara"
          />
          <kbd className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">Esc</kbd>
        </div>
        <ul className="max-h-80 overflow-y-auto p-2" role="listbox">
          {sonuc.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Sonuç yok</li>}
          {sonuc.map((o, i) => {
            const baslik = o.grup !== sonGrup ? o.grup : null;
            sonGrup = o.grup;
            return (
              <li key={o.yol + o.etiket}>
                {baslik && <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{baslik}</p>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === secili}
                  onMouseEnter={() => setSecili(i)}
                  onClick={() => git(o)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm",
                    i === secili ? "bg-primary/15 text-foreground" : "text-muted-foreground",
                  )}
                >
                  {o.etiket}
                  {i === secili && <CornerDownLeft className="h-3.5 w-3.5" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
