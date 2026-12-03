import { tl } from "@/lib/para";

const AYLAR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

/** Noktalardan yumuşak eğri (Catmull-Rom → kübik Bézier) */
function egri(n: [number, number][]): string {
  if (n.length < 2) return "";
  let d = `M${n[0]![0]},${n[0]![1]}`;
  for (let i = 0; i < n.length - 1; i++) {
    const p0 = n[i - 1] ?? n[i]!;
    const p1 = n[i]!;
    const p2 = n[i + 1]!;
    const p3 = n[i + 2] ?? p2;
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    // Kontrol noktalarını iki uç noktanın dikey aralığına sıkıştır: eğri sıfırın altına ya da tepe değerin üstüne taşmaz
    const ust = Math.min(p1[1], p2[1]);
    const alt = Math.max(p1[1], p2[1]);
    const sik = (y: number) => Math.min(alt, Math.max(ust, y));
    d += ` C${c1[0]},${sik(c1[1])} ${c2[0]},${sik(c2[1])} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/**
 * Sunucuda çizilen, bağımlılıksız alan grafiği (aylık ciro, KDV hariç).
 * Eğri SVG'de, yazılar ve imleç ipuçları HTML'de: böylece her genişlikte yazı boyutu sabit kalır.
 */
export function CiroGrafigi({ veri }: { veri: { ay: string; ciro: number }[] }) {
  const enBuyuk = Math.max(1, ...veri.map((v) => v.ciro));
  // Noktalar sütun ortalarında: ay etiketleri ve imleç sütunlarıyla hizalı
  const adim = 100 / Math.max(1, veri.length);
  const noktalar = veri.map((v, i) => [(i + 0.5) * adim, 100 - (v.ciro / enBuyuk) * 88 - 4] as [number, number]);
  const cizgi = egri(noktalar);
  const alan = `${cizgi} L${noktalar.at(-1)?.[0] ?? 100},100 L${noktalar[0]?.[0] ?? 0},100 Z`;
  const son = noktalar.at(-1);
  const izgara = [0.25, 0.5, 0.75, 1].map((o) => ({ y: 100 - o * 88 - 4, deger: enBuyuk * o }));

  return (
    <div role="img" aria-label="Son 12 ay ciro grafiği" className="flex gap-3">
      <div className="hidden w-16 shrink-0 flex-col justify-between pb-6 text-right text-[11px] tabular-nums text-muted-foreground sm:flex">
        {[...izgara].reverse().map((g) => (
          <span key={g.y}>{kisaTl(g.deger)}</span>
        ))}
        <span>₺0</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative h-56">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
            <defs>
              <linearGradient id="ciro-dolgu" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.45" />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {izgara.map((g) => (
              <line key={g.y} x1={0} x2={100} y1={g.y} y2={g.y} className="stroke-border" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={alan} fill="url(#ciro-dolgu)" />
            <path d={cizgi} fill="none" stroke="var(--primary)" strokeWidth={2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {son && (
            <span
              aria-hidden
              className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary shadow-[0_0_14px_3px_var(--primary)]"
              style={{ left: `${son[0]}%`, top: `${son[1]}%` }}
            />
          )}
          {/* İmleç ipuçları: her ay için görünmez sütun */}
          <div className="absolute inset-0 flex">
            {veri.map((v, i) => {
              const ay = Number(v.ay.slice(5, 7)) - 1;
              const n = noktalar[i]!;
              return (
                <div key={v.ay} className="group relative flex-1" tabIndex={0}>
                  <span className="absolute inset-y-0 left-1/2 w-px bg-primary/0 transition group-hover:bg-primary/40" />
                  <span
                    className="pointer-events-none absolute z-10 -translate-y-full whitespace-nowrap rounded-lg border bg-popover px-2 py-1 text-xs opacity-0 shadow-lg transition group-hover:opacity-100 group-focus:opacity-100"
                    style={{ ...(i < veri.length / 2 ? { left: "0" } : { right: "0" }), top: `calc(${n[1]}% - 8px)` }}
                  >
                    {AYLAR[ay]} {v.ay.slice(0, 4)} · <b className="tabular-nums">{tl(v.ciro)}</b>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="mt-2 flex text-[11px] text-muted-foreground">
          {veri.map((v, i) => (
            <span key={v.ay} className={`flex-1 text-center ${i === veri.length - 1 ? "font-medium text-foreground" : ""}`}>
              {AYLAR[Number(v.ay.slice(5, 7)) - 1]}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Eksen için kısa tutar: ₺1,2 bin / ₺3,4 mn */
function kisaTl(kurus: number): string {
  const tl = kurus / 100;
  if (tl >= 1_000_000) return `₺${(tl / 1_000_000).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} mn`;
  if (tl >= 1_000) return `₺${(tl / 1_000).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} bin`;
  return `₺${Math.round(tl).toLocaleString("tr-TR")}`;
}
