import { z } from "zod";

export const AYRILMIS = [
  "www", "admin", "api", "app", "mail", "smtp", "ftp", "panel", "destek", "status", "cdn", "static", "docs", "f", "test",
];

export const altAlanAdiSemasi = z
  .string({ error: "Alt alan adı zorunludur" })
  .trim()
  .toLowerCase()
  .min(3, "Alt alan adı en az 3 karakter olmalı")
  .max(40, "Alt alan adı en fazla 40 karakter olabilir")
  .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "Yalnızca küçük harf, rakam ve tire kullanılabilir; tire ile başlayıp bitemez")
  .refine((v) => !AYRILMIS.includes(v), "Bu alt alan adı kullanılamaz");

export const telefonSemasi = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .refine((v) => /^(\+90|0)?5\d{9}$/.test(v) || /^(\+90|0)?[2-4]\d{9}$/.test(v), "Geçerli bir telefon numarası girin (ör. 0532 123 45 67)");

export const sifreSemasi = z
  .string({ error: "Şifre zorunludur" })
  .min(8, "Şifre en az 8 karakter olmalı")
  .max(128, "Şifre çok uzun")
  .regex(/[A-Za-zÇĞİÖŞÜçğıöşü]/, "Şifre en az bir harf içermeli")
  .regex(/\d/, "Şifre en az bir rakam içermeli");

export const kayitSemasi = z.object({
  davet: z.uuid().optional(),
  taslak: z.object({ iz:z.uuid().optional(), ad:z.string().trim().min(1).max(100), kurus:z.number().int().positive().max(999999900), resim:z.string().max(480000).regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/) }).optional(),
  firmaAdi: z.string().trim().min(2, "Firma adı en az 2 karakter olmalı").max(120, "Firma adı çok uzun"),
  altAlanAdi: altAlanAdiSemasi,
  adSoyad: z.string().trim().min(3, "Ad soyad en az 3 karakter olmalı").max(100, "Ad soyad çok uzun"),
  eposta: z.string().trim().toLowerCase().email("Geçerli bir e-posta adresi girin"),
  telefon: telefonSemasi,
  sifre: sifreSemasi,
  kvkk: z.literal(true, { error: "KVKK aydınlatma metnini onaylamanız gerekir" }),
  kosullar: z.literal(true, { error: "Kullanım koşullarını kabul etmeniz gerekir" }),
});

export type KayitGirdisi = z.infer<typeof kayitSemasi>;
