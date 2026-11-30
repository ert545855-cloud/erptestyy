import { z } from "zod";
import { tutarAlani } from "@/modules/stok/sema";
import { isoTarih } from "@/lib/tarih";

/** Vergi kimlik no (10 hane) algoritma kontrolü */
export function vknGecerli(vkn: string): boolean {
  if (!/^\d{10}$/.test(vkn)) return false;
  const d = vkn.split("").map(Number);
  let toplam = 0;
  for (let i = 0; i < 9; i++) {
    const t = (d[i]! + 9 - i) % 10;
    let v = (t * 2 ** (9 - i)) % 9;
    if (t !== 0 && v === 0) v = 9;
    toplam += v;
  }
  return (10 - (toplam % 10)) % 10 === d[9];
}

/** T.C. kimlik no (11 hane) algoritma kontrolü */
export function tcknGecerli(tc: string): boolean {
  if (!/^[1-9]\d{10}$/.test(tc)) return false;
  const d = tc.split("").map(Number);
  const tek = d[0]! + d[2]! + d[4]! + d[6]! + d[8]!;
  const cift = d[1]! + d[3]! + d[5]! + d[7]!;
  if ((((tek * 7 - cift) % 10) + 10) % 10 !== d[9]) return false;
  return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
}

export const tarihAlani = z.string({ error: "Tarih girin" }).transform((v, ctx) => {
  try {
    return isoTarih(v);
  } catch (e) {
    ctx.addIssue({ code: "custom", message: (e as Error).message });
    return z.NEVER;
  }
});

const bosNull = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

export const cariSemasi = z
  .object({
    id: z
      .string()
      .optional()
      .transform((v) => v || null),
    tip: z.enum(["musteri", "tedarikci", "her_ikisi"], { error: "Cari tipini seçin" }),
    kod: z.string().trim().max(30).optional().transform(bosNull),
    unvan: z.string().trim().min(2, "Unvan en az 2 karakter olmalı").max(250, "Unvan çok uzun"),
    vergiNo: z.string().trim().optional().transform(bosNull),
    vergiDairesi: z.string().trim().max(100).optional().transform(bosNull),
    adres: z.string().trim().max(1000).optional().transform(bosNull),
    il: z.string().trim().max(50).optional().transform(bosNull),
    ilce: z.string().trim().max(50).optional().transform(bosNull),
    telefon: z.string().trim().max(30).optional().transform(bosNull),
    eposta: z
      .string()
      .trim()
      .optional()
      .transform(bosNull)
      .pipe(z.string().email("Geçerli bir e-posta girin").nullable()),
    riskLimiti: z.preprocess((v) => (v === "" || v === null ? undefined : v), tutarAlani("Risk limiti").optional()),
    vadeGun: z.coerce.number().int("Vade gün tam sayı olmalı").min(0).max(365).default(0),
    notlar: z.string().trim().max(2000).optional().transform(bosNull),
  })
  .superRefine((v, ctx) => {
    if (v.vergiNo) {
      if (v.vergiNo.length === 11) {
        if (!tcknGecerli(v.vergiNo)) ctx.addIssue({ code: "custom", path: ["vergiNo"], message: "T.C. kimlik numarası geçersiz" });
      } else if (!vknGecerli(v.vergiNo)) {
        ctx.addIssue({ code: "custom", path: ["vergiNo"], message: "Vergi numarası geçersiz (10 hane VKN veya 11 hane TCKN)" });
      }
    }
  });

export const tahsilatSemasi = z.object({
  cariId: z.string().uuid("Cari seçin"),
  yon: z.enum(["tahsilat", "odeme"]),
  yontem: z.enum(["nakit", "havale", "kredi_karti", "cek"], { error: "Ödeme yöntemi seçin" }),
  tutar: tutarAlani("Tutar").refine((v) => v > 0, "Tutar sıfırdan büyük olmalı"),
  tarih: tarihAlani,
  kasaHesapId: z
    .string()
    .optional()
    .transform((v) => v || null),
  cekNo: z.string().trim().max(50).optional().transform(bosNull),
  cekVade: z.preprocess((v) => (v === "" ? undefined : v), tarihAlani.optional()).transform((v) => v ?? null),
  aciklama: z.string().trim().max(500).optional().transform(bosNull),
});
