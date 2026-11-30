import type { FirmaTemasi } from "@/db/schema";

/** Hazır temalar — firma Ayarlar → Tema'dan seçer veya kendi rengini girer */
export const HAZIR_TEMALAR: Record<string, { ad: string; anaRenk: string }> = {
  okyanus: { ad: "Okyanus", anaRenk: "#2563eb" },
  zumrut: { ad: "Zümrüt", anaRenk: "#059669" },
  gunbatimi: { ad: "Gün Batımı", anaRenk: "#ea580c" },
  lavanta: { ad: "Lavanta", anaRenk: "#7c3aed" },
  bordo: { ad: "Bordo", anaRenk: "#be123c" },
  turkuaz: { ad: "Turkuaz", anaRenk: "#0891b2" },
  grafit: { ad: "Grafit", anaRenk: "#334155" },
  altin: { ad: "Altın", anaRenk: "#ca8a04" },
  bakir: { ad: "Bakır", anaRenk: "#d9956a" },
  buz: { ad: "Buz", anaRenk: "#8fa3bf" },
};

/** Cam görünümünün varsayılanları */
export const CAM_VARSAYILAN = { bulaniklik: 16, opaklik: 6, doygunluk: 150 } as const;

export const YAZI_TIPLERI: Record<NonNullable<FirmaTemasi["yaziTipi"]>, { ad: string; css: string }> = {
  sistem: { ad: "Sistem", css: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif' },
  inter: { ad: "Inter benzeri", css: '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif' },
  serif: { ad: "Serif", css: 'ui-serif, Georgia, Cambria, "Times New Roman", serif' },
  mono: { ad: "Eşaralıklı", css: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace' },
};

function hexGecerli(h?: string): h is string {
  return !!h && /^#[0-9a-f]{6}$/i.test(h);
}

/** WCAG göreli parlaklık → ana renk üzerinde beyaz mı siyah mı yazı */
export function kontrastRenk(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Beyaz ve siyah yazının kontrast oranlarını karşılaştır, daha okunaklı olanı seç
  const beyaz = 1.05 / (L + 0.05);
  const siyah = (L + 0.05) / 0.05;
  return siyah > beyaz ? "#0a0a0a" : "#ffffff";
}

/** Firma temasını CSS değişkenlerine çevirir (layout'ta <style> olarak basılır) */
export function temaCss(t: FirmaTemasi): string {
  const ana = hexGecerli(t.anaRenk) ? t.anaRenk : (HAZIR_TEMALAR[t.hazirTema ?? "okyanus"]?.anaRenk ?? "#2563eb");
  const yaricap = Math.min(24, Math.max(0, Number(t.koseYaricapi ?? 10)));
  const yazi = YAZI_TIPLERI[t.yaziTipi ?? "sistem"]?.css ?? YAZI_TIPLERI.sistem.css;
  const yogun = t.yogunluk === "sikisik";
  const degiskenler = `--primary:${ana};--primary-foreground:${kontrastRenk(ana)};--ring:${ana};--radius:${yaricap / 16}rem;--font-govde:${yazi};--yogunluk:${yogun ? "0.85" : "1"};`;
  // Özel CSS: yalnızca güvenli alt küme (</style> kaçışı engellenir)
  const ozel = (t.ozelCss ?? "").replace(/<\/?style/gi, "").replace(/@import/gi, "").slice(0, 5000);
  const cam = t.gorunum === "cam" ? camCss(ana, t.cam) : "";
  return `:root,.dark{${degiskenler}}\n${cam}${ozel}`;
}

function sinirla(v: unknown, alt: number, ust: number, varsayilan: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(ust, Math.max(alt, n)) : varsayilan;
}

/**
 * Buzlu cam (glassmorphism) görünümü: ana renkten yayılan ışıklı zemin üzerinde
 * yarı saydam, arkasını bulanıklaştıran kartlar ve menüler. Açık ve koyu modda çalışır.
 * Tasarım dili, MIT lisanslı "Glassmorphism Admin Panel UI" (nesdesignco) projesinden uyarlanmıştır;
 * bkz. THIRD_PARTY_NOTICES.md.
 */
export function camCss(anaRenk: string, ayar: FirmaTemasi["cam"] = {}): string {
  const bulanik = sinirla(ayar?.bulaniklik, 0, 40, CAM_VARSAYILAN.bulaniklik);
  const op = sinirla(ayar?.opaklik, 2, 30, CAM_VARSAYILAN.opaklik) / 100;
  const doy = sinirla(ayar?.doygunluk, 100, 200, CAM_VARSAYILAN.doygunluk);
  const rgb = hexRgb(anaRenk).join(",");
  // Işık lekeleri için ana rengin iki komşu tonu (renk çemberinde ±45°)
  const ton1 = tonKaydir(anaRenk, 45).join(",");
  const ton2 = tonKaydir(anaRenk, -50).join(",");
  const f = (x: number) => x.toFixed(3);
  const filtre = `blur(${bulanik}px) saturate(${doy}%)`;
  const foto = guvenliUrl(ayar?.arkaPlanUrl);

  // Sahne: fotoğraf varsa karartılmış fotoğraf, yoksa yavaşça kayan bulanık ışık lekeleri
  const sahne = foto
    ? `body::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(rgba(238,240,245,0.55),rgba(238,240,245,0.70)),url("${foto}") center/cover no-repeat;}
.dark body::before{background:linear-gradient(rgba(6,6,8,0.45),rgba(6,6,8,0.62)),url("${foto}") center/cover no-repeat;}`
    : `body::before{content:"";position:fixed;inset:-15%;z-index:-1;pointer-events:none;background:radial-gradient(30% 32% at 18% 22%,rgba(${rgb},0.30),transparent 70%),radial-gradient(28% 30% at 82% 18%,rgba(${ton1},0.22),transparent 70%),radial-gradient(36% 34% at 62% 88%,rgba(${ton2},0.20),transparent 70%);filter:blur(30px);animation:cam-isik 32s ease-in-out infinite alternate;}
.dark body::before{background:radial-gradient(30% 32% at 18% 22%,rgba(${rgb},0.42),transparent 70%),radial-gradient(28% 30% at 82% 18%,rgba(${ton1},0.30),transparent 70%),radial-gradient(36% 34% at 62% 88%,rgba(${ton2},0.26),transparent 70%);}
@keyframes cam-isik{0%{transform:translate3d(0,0,0) rotate(0deg)}50%{transform:translate3d(4%,-3%,0) rotate(6deg) scale(1.05)}100%{transform:translate3d(-3%,4%,0) rotate(-5deg)}}
@media (prefers-reduced-motion:reduce){body::before{animation:none}}`;

  return `
:root{--cam-rgb:${rgb};--cam-zemin:#eef0f5;--background:#eef0f5;--card:rgba(255,255,255,${f(0.5 + op)});--popover:rgba(255,255,255,0.92);--sidebar:rgba(255,255,255,${f(0.35 + op)});--border:rgba(15,23,42,0.08);--input:rgba(15,23,42,0.12);--muted:rgba(15,23,42,0.05);--secondary:rgba(15,23,42,0.06);--accent:rgba(${rgb},0.12);--cam-cizgi:rgba(255,255,255,0.7);}
.dark{--cam-zemin:#0a0a0a;--background:#0a0a0a;--card:rgba(255,255,255,${f(op)});--popover:rgba(18,18,20,0.92);--sidebar:rgba(255,255,255,${f(op * 0.8)});--border:rgba(255,255,255,${f(0.06 + op * 0.6)});--input:rgba(255,255,255,0.12);--muted:rgba(255,255,255,0.06);--muted-foreground:rgba(255,255,255,0.62);--secondary:rgba(255,255,255,0.08);--accent:rgba(${rgb},0.16);--cam-cizgi:rgba(255,255,255,0.10);}
body{background:var(--cam-zemin);}
${sahne}
.bg-card,.bg-sidebar,.bg-popover,.cam-yuzey{-webkit-backdrop-filter:${filtre};backdrop-filter:${filtre};}
.bg-card{box-shadow:inset 0 1px 0 var(--cam-cizgi),0 8px 32px rgba(0,0,0,0.08);}
.dark .bg-card{box-shadow:inset 0 1px 0 var(--cam-cizgi),0 8px 32px rgba(0,0,0,0.35);}
.dark .bg-card:hover{border-color:rgba(255,255,255,${f(0.11 + op * 0.6)});}
`;
}

function hexRgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

/** Rengi HSL çemberinde döndürür (ışık lekelerinde uyumlu komşu tonlar için) */
function tonKaydir(hex: string, derece: number): [number, number, number] {
  const [r, g, b] = hexRgb(hex).map((v) => v / 255) as [number, number, number];
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  let h = 0;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  h = (h * 60 + derece + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [a, bb, cc] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [a, bb, cc].map((v) => Math.round((v + m) * 255)) as [number, number, number];
}

/** CSS url() içine güvenle konabilecek https adresi; değilse null */
function guvenliUrl(u?: string): string | null {
  return u && /^https:\/\/[^\s"'()<>\\]+$/.test(u) && u.length <= 500 ? u : null;
}
