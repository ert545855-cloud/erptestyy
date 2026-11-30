import { tl } from "@/lib/para";

const AYLAR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

/** Sunucuda çizilen, bağımlılıksız SVG sütun grafiği (aylık ciro, KDV hariç) */
export function CiroGrafigi({ veri }: { veri: { ay: string; ciro: number }[] }) {
  const enBuyuk = Math.max(1, ...veri.map((v) => v.ciro));
  const G = 640;
  const Y = 220;
  const alt = 24;
  const genislik = G / veri.length;
  return (
    <svg viewBox={`0 0 ${G} ${Y + alt}`} className="h-auto w-full" role="img" aria-label="Son 12 ay ciro grafiği">
      {[0.25, 0.5, 0.75, 1].map((o) => (
        <line key={o} x1={0} x2={G} y1={Y - Y * o} y2={Y - Y * o} className="stroke-border" strokeDasharray="3 4" />
      ))}
      {veri.map((v, i) => {
        const h = Math.max(v.ciro > 0 ? 3 : 0, (v.ciro / enBuyuk) * (Y - 12));
        const ay = Number(v.ay.slice(5, 7)) - 1;
        return (
          <g key={v.ay}>
            <rect
              x={i * genislik + genislik * 0.18}
              y={Y - h}
              width={genislik * 0.64}
              height={h}
              rx={4}
              className={i === veri.length - 1 ? "fill-primary" : "fill-primary/45"}
            >
              <title>{`${AYLAR[ay]} ${v.ay.slice(0, 4)}: ${tl(v.ciro)}`}</title>
            </rect>
            <text x={i * genislik + genislik / 2} y={Y + 16} textAnchor="middle" className="fill-muted-foreground text-[11px]">
              {AYLAR[ay]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
