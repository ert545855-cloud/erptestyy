import { z } from "zod";
import { kurusaCevir } from "@/lib/para";

const uuid = (m: string) => z.string().uuid(m);
const opsiyonelUuid = z
  .string()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null))
  .pipe(z.string().uuid("Geçersiz seçim").nullable());

export const tutarAlani = (etiket: string) =>
  z
    .union([z.string(), z.number()])
    .transform((v, ctx) => {
      try {
        const k = kurusaCevir(v);
        if (k < 0) {
          ctx.addIssue({ code: "custom", message: `${etiket} negatif olamaz` });
          return z.NEVER;
        }
        return k;
      } catch {
        ctx.addIssue({ code: "custom", message: `${etiket} geçerli bir tutar olmalı (ör. 1.250,50)` });
        return z.NEVER;
      }
    });

export const miktarAlani = (etiket = "Miktar") =>
  z
    .union([z.string(), z.number()])
    .transform((v, ctx) => {
      const s = String(v).trim().replace(",", ".");
      if (!/^-?\d+(\.\d{1,3})?$/.test(s)) {
        ctx.addIssue({ code: "custom", message: `${etiket} en fazla 3 ondalıklı bir sayı olmalı` });
        return z.NEVER;
      }
      return s;
    });

export const urunSemasi = z.object({
  id: opsiyonelUuid,
  ad: z.string().trim().min(2, "Ürün adı en az 2 karakter olmalı").max(200, "Ürün adı çok uzun"),
  /** Boş bırakılırsa otomatik verilir (URN-00001…) */
  raf: z.string().trim().max(100).optional(),
  varyant: z.string().trim().max(150).optional(),
  stokKodu: z.string().trim().max(50, "Stok kodu en fazla 50 karakter").default(""),
  barkod: z
    .string()
    .trim()
    .max(64, "Barkod çok uzun")
    .regex(/^[0-9A-Za-z\-.]*$/, "Barkod yalnızca harf, rakam, nokta ve tire içerebilir")
    .optional()
    .transform((v) => v || null),
  kategoriId: opsiyonelUuid,
  birimId: uuid("Birim seçin"),
  kdvOraniId: uuid("KDV oranı seçin"),
  alisFiyati: tutarAlani("Alış fiyatı"),
  satisFiyati: tutarAlani("Satış fiyatı"),
  kdvDahil: z.coerce.boolean().default(true),
  kritikStok: miktarAlani("Kritik stok").default("0"),
  gorselUrl: z
    .string()
    .trim()
    .url("Geçerli bir görsel adresi girin")
    .optional()
    .or(z.literal(""))
    .transform((v) => v || null),
  aciklama: z.string().trim().max(2000).optional().transform((v) => v || null),
});
export type UrunGirdisi = z.input<typeof urunSemasi>;

export const STOK_HAREKET_TIPLERI = {
  giris: "Stok girişi",
  cikis: "Stok çıkışı",
  sayim: "Sayım",
  fire: "Fire",
} as const;

export const stokHareketSemasi = z.object({
  urunId: uuid("Ürün seçin"),
  depoId: uuid("Depo seçin"),
  tip: z.enum(["giris", "cikis", "sayim", "fire"], { error: "Hareket tipi seçin" }),
  /** sayımda: sayılan miktar; diğerlerinde: pozitif miktar */
  miktar: miktarAlani(),
  birimMaliyet: tutarAlani("Birim maliyet").optional(),
  aciklama: z.string().trim().max(500).optional(),
});

export const transferSemasi = z
  .object({
    kaynakDepoId: uuid("Kaynak depo seçin"),
    hedefDepoId: uuid("Hedef depo seçin"),
    aciklama: z.string().trim().max(500).optional(),
    satirlar: z
      .array(z.object({ urunId: uuid("Ürün seçin"), miktar: miktarAlani() }))
      .min(1, "En az bir ürün ekleyin"),
  })
  .refine((v) => v.kaynakDepoId !== v.hedefDepoId, {
    message: "Kaynak ve hedef depo farklı olmalı",
    path: ["hedefDepoId"],
  });

export const depoSemasi = z.object({
  id: opsiyonelUuid,
  kod: z.string().trim().min(1, "Depo kodu zorunludur").max(20),
  ad: z.string().trim().min(2, "Depo adı zorunludur").max(100),
  adres: z.string().trim().max(500).optional().transform((v) => v || null),
});

export const kategoriSemasi = z.object({
  ad: z.string().trim().min(2, "Kategori adı zorunludur").max(100),
  ustKategoriId: opsiyonelUuid,
});
