/** Tarih yardımcıları — arayüzde her zaman GG.AA.YYYY, saat dilimi Europe/Istanbul */

const SAAT_DILIMI = "Europe/Istanbul";

export function tarihYazi(d: Date | string | null | undefined): string {
  if (!d) return "";
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, g] = d.split("-");
    return `${g}.${m}.${y}`;
  }
  const t = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: SAAT_DILIMI,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(t);
}

export function tarihSaatYazi(d: Date | string | null | undefined): string {
  if (!d) return "";
  const t = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: SAAT_DILIMI,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(t);
}

/** "GG.AA.YYYY" → "YYYY-AA-GG" (veritabanı için) */
export function isoTarih(girdi: string): string {
  const s = girdi.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (!m) throw new Error("Tarih GG.AA.YYYY biçiminde olmalı");
  const [, g, a, y] = m;
  const iso = `${y}-${a!.padStart(2, "0")}-${g!.padStart(2, "0")}`;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) {
    throw new Error("Geçersiz tarih");
  }
  return iso;
}

/** İstanbul saatine göre bugünün tarihi (YYYY-AA-GG) */
export function bugunIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: SAAT_DILIMI }).format(new Date());
}

export function gunEkle(iso: string, gun: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + gun);
  return d.toISOString().slice(0, 10);
}

export function gunFarki(iso1: string, iso2: string): number {
  const a = new Date(`${iso1}T00:00:00Z`).getTime();
  const b = new Date(`${iso2}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}
