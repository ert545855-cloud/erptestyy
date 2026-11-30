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
};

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
  return L > 0.4 ? "#0a0a0a" : "#ffffff";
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
  return `:root,.dark{${degiskenler}}\n${ozel}`;
}
