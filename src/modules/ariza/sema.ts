import { z } from "zod";
import { tutarAlani } from "@/modules/stok/sema";

export const ONCELIKLER = { acil: "Acil", yuksek: "Yüksek", normal: "Normal", dusuk: "Düşük" } as const;
export type Oncelik = keyof typeof ONCELIKLER;

export const DURUMLAR = {
  acik: "Açık",
  atandi: "Atandı",
  islemde: "İşlemde",
  beklemede: "Beklemede (parça/onay)",
  cozuldu: "Çözüldü",
  kapandi: "Kapandı",
  iptal: "İptal",
} as const;
export type Durum = keyof typeof DURUMLAR;
export const ACIK_DURUMLAR: Durum[] = ["acik", "atandi", "islemde", "beklemede"];

export const KONUM_TURLERI = { magaza: "Mağaza", ortak_alan: "Ortak alan", teknik: "Teknik alan", diger: "Diğer" } as const;
export const PERIYOT_BIRIMLERI = { gun: "Gün", hafta: "Hafta", ay: "Ay", yil: "Yıl" } as const;

/** Öncelik başına varsayılan çözüm hedefi (saat) */
export const VARSAYILAN_SLA: Record<Oncelik, number> = { acil: 4, yuksek: 24, normal: 72, dusuk: 168 };

const bos = (v: unknown) => (typeof v === "string" ? v.trim() || null : (v ?? null));
const opMetin = (max: number) => z.preprocess(bos, z.string().max(max).nullable());
const opUuid = z.preprocess(bos, z.string().uuid("Geçersiz seçim").nullable());
const gunTarih = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tarih seçin");

export const arizaSemasi = z.object({
  id: z.preprocess(bos, z.string().uuid().nullable()),
  baslik: z.string().trim().min(3, "Kısa bir başlık yazın (en az 3 karakter)").max(200),
  aciklama: opMetin(4000),
  kategoriId: opUuid,
  konumId: opUuid,
  ekipmanId: opUuid,
  cariId: opUuid,
  bildiren: opMetin(200),
  oncelik: z.enum(["acil", "yuksek", "normal", "dusuk"]).default("normal"),
  atananKullaniciId: opUuid,
});

export const durumSemasi = z.object({
  id: z.string().uuid(),
  durum: z.enum(["acik", "atandi", "islemde", "beklemede", "cozuldu", "kapandi", "iptal"]),
  not: opMetin(2000),
});

export const cozumSemasi = z.object({
  id: z.string().uuid(),
  cozumNotu: opMetin(4000),
  maliyet: tutarAlani("Maliyet").optional().default(0),
});

export const yorumSemasi = z.object({ id: z.string().uuid(), metin: z.string().trim().min(1, "Bir şey yazın").max(2000) });

export const kategoriSemasi = z.object({
  id: z.preprocess(bos, z.string().uuid().nullable()),
  ad: z.string().trim().min(2, "Ad en az 2 karakter").max(60),
  aktif: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).default(true),
});

export const konumSemasi = z.object({
  id: z.preprocess(bos, z.string().uuid().nullable()),
  ad: z.string().trim().min(1, "Konum adını yazın").max(120),
  kat: opMetin(40),
  tur: z.enum(["magaza", "ortak_alan", "teknik", "diger"]).default("ortak_alan"),
  cariId: opUuid,
});

export const ekipmanSemasi = z.object({
  id: z.preprocess(bos, z.string().uuid().nullable()),
  ad: z.string().trim().min(2, "Ekipman adını yazın").max(120),
  kod: opMetin(40),
  konumId: opUuid,
  kategoriId: opUuid,
  marka: opMetin(80),
  model: opMetin(80),
  seriNo: opMetin(80),
  notlar: opMetin(2000),
});

export const bakimPlanSemasi = z.object({
  id: z.preprocess(bos, z.string().uuid().nullable()),
  ad: z.string().trim().min(3, "Plan adını yazın").max(160),
  aciklama: opMetin(2000),
  ekipmanId: opUuid,
  konumId: opUuid,
  kategoriId: opUuid,
  periyotBirim: z.enum(["gun", "hafta", "ay", "yil"]),
  periyotAralik: z.coerce.number().int().min(1, "En az 1").max(365, "En fazla 365"),
  sonrakiTarih: gunTarih,
  onceGun: z.coerce.number().int().min(0).max(60).default(0),
  atananKullaniciId: opUuid,
  oncelik: z.enum(["acil", "yuksek", "normal", "dusuk"]).default("normal"),
  /** Satır başına bir kontrol maddesi */
  kontrolListesi: z
    .string()
    .optional()
    .transform((v) => (v ?? "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, 50).map((madde) => ({ madde: madde.slice(0, 200) }))),
  aktif: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).default(true),
});

export const slaSemasi = z.object({
  acil: z.coerce.number().int().min(1).max(720),
  yuksek: z.coerce.number().int().min(1).max(720),
  normal: z.coerce.number().int().min(1).max(2160),
  dusuk: z.coerce.number().int().min(1).max(8760),
});
