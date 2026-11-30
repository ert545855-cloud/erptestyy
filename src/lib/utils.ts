import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Türkçe karakterleri sadeleştirip alt alan adına uygun hale getirir */
export function sluglastir(metin: string): string {
  const harita: Record<string, string> = { ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u" };
  return metin
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıİöşü]/g, (h) => harita[h] ?? h)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function trBuyuk(s: string) {
  return s.toLocaleUpperCase("tr-TR");
}
