import { z } from "zod";
import { isoTarih } from "@/lib/tarih";
import { miktarAlani, tutarAlani } from "@/modules/stok/sema";

export const BELGE_TURLERI = { teklif: "Teklif", siparis: "Sipariş", irsaliye: "İrsaliye", fatura: "Fatura" } as const;
export const BELGE_YONLERI = { satis: "Satış", alis: "Alış" } as const;
export const BELGE_DURUMLARI = {
  taslak: "Taslak",
  onaylandi: "Onaylandı",
  donusturuldu: "Dönüştürüldü",
  iptal: "İptal",
} as const;

/** GİB uyumlu 3 harfli önekler: ÖNEK + YIL + 9 hane = 16 karakter */
export const BELGE_ONEKLERI: Record<string, string> = {
  "satis:teklif": "TKF",
  "satis:siparis": "SSP",
  "satis:irsaliye": "SIR",
  "satis:fatura": "SFT",
  "alis:teklif": "ATK",
  "alis:siparis": "ASP",
  "alis:irsaliye": "AIR",
  "alis:fatura": "AFT",
};

/** Akıştaki sonraki tür */
export const SONRAKI_TUR: Record<string, ("siparis" | "irsaliye" | "fatura")[]> = {
  teklif: ["siparis", "fatura"],
  siparis: ["irsaliye", "fatura"],
  irsaliye: ["fatura"],
  fatura: [],
};

const tarih = z.string().transform((v, ctx) => {
  try {
    return isoTarih(v);
  } catch (e) {
    ctx.addIssue({ code: "custom", message: (e as Error).message });
    return z.NEVER;
  }
});

export const belgeSatiriSemasi = z.object({
  urunId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => v || null),
  aciklama: z.string().trim().min(1, "Satır açıklaması zorunludur").max(500),
  miktar: miktarAlani().refine((v) => Number(v) > 0, "Miktar sıfırdan büyük olmalı"),
  birim: z.string().trim().max(20).default("ADET"),
  birimFiyat: tutarAlani("Birim fiyat"),
  iskontoYuzde: z.coerce
    .number({ error: "İskonto sayı olmalı" })
    .min(0, "İskonto negatif olamaz")
    .max(100, "İskonto en fazla %100")
    .default(0),
  kdvOrani: z.coerce.number().int().min(0).max(100),
});

export const belgeSemasi = z.object({
  id: z.string().optional().transform((v) => v || null),
  tur: z.enum(["teklif", "siparis", "irsaliye", "fatura"]),
  yon: z.enum(["satis", "alis"]),
  cariId: z.string().uuid("Cari seçin"),
  depoId: z.string().optional().transform((v) => v || null),
  tarih,
  vadeTarihi: z.preprocess((v) => (v === "" || v === null ? undefined : v), tarih.optional()).transform((v) => v ?? null),
  notlar: z.string().trim().max(2000).optional().transform((v) => v || null),
  /** Faturada fiyatlar KDV dahil girildi mi? */
  kdvDahilFiyat: z.coerce.boolean().default(false),
  satirlar: z.array(belgeSatiriSemasi).min(1, "En az bir satır ekleyin").max(500, "En fazla 500 satır"),
});

export const posSemasi = z.object({
  cariId: z.string().optional().transform((v) => v || null),
  depoId: z.string().uuid("Depo seçin"),
  kasaHesapId: z.string().uuid("Kasa seçin"),
  odemeYontemi: z.enum(["nakit", "kredi_karti", "havale"]),
  /** Müşteriden alınan nakit (para üstü hesabı için) */
  alinan: tutarAlani("Alınan tutar").optional(),
  sepet: z
    .array(
      z.object({
        urunId: z.string().uuid(),
        miktar: miktarAlani().refine((v) => Number(v) > 0, "Miktar sıfırdan büyük olmalı"),
        /** KDV dahil birim satış fiyatı (kuruş) */
        fiyatKurus: z.number().int().min(0),
        iskontoYuzde: z.number().min(0).max(100).default(0),
      }),
    )
    .min(1, "Sepet boş"),
  /** İnternetsiz satış: istemcinin ürettiği tekil anahtar (tekrar gönderimde aynı satış yazılmaz) */
  istemciAnahtari: z.string().uuid().optional(),
  /** İnternetsiz satış: satışın kasada yapıldığı an (ISO); son 7 gün içinde olmalı */
  satisZamani: z.string().datetime({ offset: true }).optional(),
});
