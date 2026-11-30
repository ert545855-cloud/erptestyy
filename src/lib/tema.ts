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
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(anaRenk.slice(i, i + 2), 16));
  const rgb = `${r},${g},${b}`;
  const f = (x: number) => x.toFixed(3);
  const filtre = `blur(${bulanik}px) saturate(${doy}%)`;
  return `
:root{--cam-rgb:${rgb};--cam-zemin:#eef0f5;--background:#eef0f5;--card:rgba(255,255,255,${f(0.5 + op)});--popover:rgba(255,255,255,0.92);--sidebar:rgba(255,255,255,${f(0.35 + op)});--border:rgba(15,23,42,0.08);--input:rgba(15,23,42,0.12);--muted:rgba(15,23,42,0.05);--secondary:rgba(15,23,42,0.06);--accent:rgba(${rgb},0.12);}
.dark{--cam-zemin:#0a0a0a;--background:#0a0a0a;--card:rgba(255,255,255,${f(op)});--popover:rgba(18,18,20,0.92);--sidebar:rgba(255,255,255,${f(op * 0.6)});--border:rgba(255,255,255,${f(0.06 + op * 0.6)});--input:rgba(255,255,255,0.12);--muted:rgba(255,255,255,0.06);--muted-foreground:rgba(255,255,255,0.6);--secondary:rgba(255,255,255,0.08);--accent:rgba(${rgb},0.16);}
body{background:radial-gradient(ellipse 80% 60% at 0% 0%,rgba(${rgb},0.22),transparent 60%),radial-gradient(ellipse 70% 55% at 100% 0%,rgba(${rgb},0.14),transparent 60%),radial-gradient(ellipse 90% 70% at 50% 110%,rgba(${rgb},0.10),transparent 60%),var(--cam-zemin);background-attachment:fixed;}
.bg-card,.bg-sidebar,.bg-popover,.bg-background\\/90{-webkit-backdrop-filter:${filtre};backdrop-filter:${filtre};}
.bg-card{box-shadow:inset 0 1px 0 rgba(255,255,255,0.08),0 8px 32px rgba(0,0,0,0.10);}
.dark .bg-card{box-shadow:inset 0 1px 0 rgba(255,255,255,0.06),0 8px 32px rgba(0,0,0,0.35);}
.dark .bg-card:hover{border-color:rgba(255,255,255,${f(0.11 + op * 0.6)});}
`;
}
