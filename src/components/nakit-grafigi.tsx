import { tl } from "@/lib/para";

/**
 * Günlük nakit bakiyesi grafiği (sunucuda çizilir). Sıfırın altı kırmızı alanla gösterilir.
 */
export function NakitGrafigi({ gunler }: { gunler: { tarih: string; bakiye: number }[] }) {
  if (gunler.length < 2) return null;
  const G = 600;
  const Y = 180;
  const degerler = gunler.map((g) => g.bakiye);
  const ust = Math.max(0, ...degerler);
  const alt = Math.min(0, ...degerler);
  const aralik = ust - alt || 1;
  const x = (i: number) => (i / (gunler.length - 1)) * G;
  const y = (v: number) => ((ust - v) / aralik) * (Y - 8) + 4;
  const sifir = y(0);
  const cizgi = gunler.map((g, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(g.bakiye).toFixed(1)}`).join(" ");
  const alan = `${cizgi} L${G},${sifir} L0,${sifir} Z`;
  const ay = (t: string) => new Date(`${t}T12:00:00`).toLocaleDateString("tr-TR", { day: "2-digit", month: "short" });
  const isaretler = [0, Math.floor((gunler.length - 1) / 3), Math.floor(((gunler.length - 1) * 2) / 3), gunler.length - 1];
  const eksiVar = alt < 0;
  return (
    <figure className="space-y-2">
      <div className="relative">
        <svg viewBox={`0 0 ${G} ${Y}`} preserveAspectRatio="none" className="h-48 w-full" role="img" aria-label="Günlük tahmini nakit bakiyesi">
          <defs>
            <clipPath id="nakit-ust">
              <rect x="0" y="0" width={G} height={sifir} />
            </clipPath>
            <clipPath id="nakit-alt">
              <rect x="0" y={sifir} width={G} height={Y - sifir} />
            </clipPath>
          </defs>
          <path d={alan} className="fill-primary/15" clipPath="url(#nakit-ust)" />
          {eksiVar && <path d={alan} className="fill-destructive/25" clipPath="url(#nakit-alt)" />}
          <line x1="0" x2={G} y1={sifir} y2={sifir} className="stroke-muted-foreground/40" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          <path d={cizgi} className="fill-none stroke-primary" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute left-1 top-0 text-[10px] text-muted-foreground">{tl(ust)}</span>
        {eksiVar && <span className="absolute bottom-0 left-1 text-[10px] text-destructive">{tl(alt)}</span>}
      </div>
      <figcaption className="flex justify-between text-[11px] text-muted-foreground">
        {isaretler.map((i) => (
          <span key={i}>{ay(gunler[i]!.tarih)}</span>
        ))}
      </figcaption>
    </figure>
  );
}
