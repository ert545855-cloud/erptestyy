import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  inet,
  integer,
  jsonb,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  bigserial,
} from "drizzle-orm/pg-core";
import { erp, id, softDelete, zamanDamgalari } from "./_ortak";

/* ------------------------------------------------------------------ */
/*  Kimlik doğrulama (Better Auth) — kiracıdan bağımsız, global        */
/* ------------------------------------------------------------------ */

export const kullanicilar = erp.table(
  "kullanicilar",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    telefon: text("telefon"),
    superAdmin: boolean("super_admin").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("kullanicilar_email_uq").on(sql`lower(${t.email})`)],
);

export const oturumlar = erp.table(
  "oturumlar",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => kullanicilar.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("oturumlar_user_idx").on(t.userId)],
);

export const hesaplar = erp.table(
  "hesaplar",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => kullanicilar.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("hesaplar_user_idx").on(t.userId)],
);

export const dogrulamalar = erp.table(
  "dogrulamalar",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("dogrulamalar_identifier_idx").on(t.identifier)],
);

/* ------------------------------------------------------------------ */
/*  Firmalar (kiracılar)                                               */
/* ------------------------------------------------------------------ */

export const firmaDurumu = erp.enum("firma_durumu", [
  "aktif",
  "salt_okunur",
  "askida",
  "kapatildi",
]);

export const firmalar = erp.table(
  "firmalar",
  {
    id: id(),
    ad: text("ad").notNull(),
    altAlanAdi: text("alt_alan_adi").notNull(),
    vergiNo: text("vergi_no"),
    vergiDairesi: text("vergi_dairesi"),
    adres: text("adres"),
    telefon: text("telefon"),
    eposta: text("eposta"),
    logoUrl: text("logo_url"),
    durum: firmaDurumu("durum").notNull().default("aktif"),
    askiyaAlmaSebebi: text("askiya_alma_sebebi"),
    kapatmaTalebiAt: timestamp("kapatma_talebi_at", { withTimezone: true }),
    ...zamanDamgalari,
    ...softDelete,
  },
  (t) => [
    uniqueIndex("firmalar_alt_alan_adi_uq").on(sql`lower(${t.altAlanAdi})`),
    index("firmalar_durum_idx").on(t.durum),
  ],
);

/** Firmaya özel ayarlar: tema, belge önekleri, SMTP vb. (firma başına tek satır) */
export const firmaAyarlari = erp.table("firma_ayarlari", {
  firmaId: uuid("firma_id")
    .primaryKey()
    .references(() => firmalar.id, { onDelete: "cascade" }),
  tema: jsonb("tema").$type<FirmaTemasi>().notNull().default({}),
  belgeOnekleri: jsonb("belge_onekleri")
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  varsayilanDepoId: uuid("varsayilan_depo_id"),
  smtp: jsonb("smtp").$type<FirmaSmtp | null>(),
  /** Firmanın kullandığı modüller (kurulum sihirbazında seçilir); null = paketteki tüm modüller */
  moduller: text("moduller").array(),
  /** Kurulum sihirbazı tamamlandı mı; null iken panel yerine sihirbaz açılır */
  kurulumTamamAt: timestamp("kurulum_tamam_at", { withTimezone: true }),
  /** Arıza modülü: öncelik başına SLA (çözüm hedefi, saat) */
  arizaAyarlari: jsonb("ariza_ayarlari").$type<ArizaAyarlari>().notNull().default({}),
  ...zamanDamgalari,
});

export type ArizaAyarlari = { sla?: Partial<Record<"dusuk" | "normal" | "yuksek" | "acil", number>> };

export type FirmaTemasi = {
  hazirTema?: string;
  anaRenk?: string;
  koseYaricapi?: number;
  yaziTipi?: "sistem" | "inter" | "serif" | "mono";
  varsayilanMod?: "acik" | "koyu" | "sistem";
  yogunluk?: "rahat" | "sikisik";
  logoUrl?: string;
  ozelCss?: string;
  /** "duz" klasik görünüm, "cam" buzlu cam (glassmorphism) görünüm */
  gorunum?: "duz" | "cam";
  cam?: CamAyarlari;
};

export type CamAyarlari = {
  /** Arka plan bulanıklığı (px, 0–40) */
  bulaniklik?: number;
  /** Kart saydamlığı (yüzde, 2–30) */
  opaklik?: number;
  /** Renk doygunluğu (yüzde, 100–200) */
  doygunluk?: number;
  /** İsteğe bağlı arka plan fotoğrafı (https). Boşsa ana renkten hareketli ışık zemini çizilir. */
  arkaPlanUrl?: string;
};

export type FirmaSmtp = {
  host: string;
  port: number;
  guvenli: boolean;
  kullanici: string;
  /** AES-256-GCM ile şifrelenmiş parola (bkz. src/lib/sifreleme.ts) */
  parolaSifreli: string;
  gonderenAd: string;
  gonderenEposta: string;
};

/* ------------------------------------------------------------------ */
/*  Paketler ve abonelik                                               */
/* ------------------------------------------------------------------ */

export const paketler = erp.table("paketler", {
  id: id(),
  kod: text("kod").notNull().unique(),
  ad: text("ad").notNull(),
  aciklama: text("aciklama"),
  aylikFiyatKurus: integer("aylik_fiyat_kurus").notNull(),
  yillikFiyatKurus: integer("yillik_fiyat_kurus").notNull(),
  /** null = sınırsız */
  kullaniciLimiti: integer("kullanici_limiti"),
  urunLimiti: integer("urun_limiti"),
  depoLimiti: integer("depo_limiti"),
  moduller: text("moduller").array().notNull().default(sql`'{}'::text[]`),
  ozellikler: jsonb("ozellikler").$type<string[]>().notNull().default([]),
  iyzicoAylikPlanRef: text("iyzico_aylik_plan_ref"),
  iyzicoYillikPlanRef: text("iyzico_yillik_plan_ref"),
  aktif: boolean("aktif").notNull().default(true),
  sira: integer("sira").notNull().default(0),
  ...zamanDamgalari,
});

export const abonelikDurumu = erp.enum("abonelik_durumu", [
  /** Kayıt oldu, ilk ödeme yapılmadı: yalnız abonelik sayfası açık */
  "odeme_bekliyor",
  "deneme",
  "aktif",
  "gecikmede",
  "salt_okunur",
  "iptal",
]);
export const odemePeriyodu = erp.enum("odeme_periyodu", ["aylik", "yillik"]);

export const abonelikler = erp.table(
  "abonelikler",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    paketId: uuid("paket_id")
      .notNull()
      .references(() => paketler.id),
    durum: abonelikDurumu("durum").notNull().default("deneme"),
    periyot: odemePeriyodu("periyot").notNull().default("aylik"),
    denemeBitis: timestamp("deneme_bitis", { withTimezone: true }),
    donemBaslangic: timestamp("donem_baslangic", { withTimezone: true }),
    donemBitis: timestamp("donem_bitis", { withTimezone: true }),
    /** Başarısız ödeme sonrası 7 günlük ek süre bitişi */
    ekSureBitis: timestamp("ek_sure_bitis", { withTimezone: true }),
    sonUyariAt: timestamp("son_uyari_at", { withTimezone: true }),
    iyzicoAbonelikRef: text("iyzico_abonelik_ref"),
    iyzicoMusteriRef: text("iyzico_musteri_ref"),
    iptalAt: timestamp("iptal_at", { withTimezone: true }),
    ...zamanDamgalari,
  },
  (t) => [
    uniqueIndex("abonelikler_firma_uq").on(t.firmaId),
    index("abonelikler_durum_idx").on(t.durum),
    uniqueIndex("abonelikler_iyzico_uq").on(t.iyzicoAbonelikRef),
  ],
);

export const abonelikOdemeleri = erp.table(
  "abonelik_odemeleri",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    abonelikId: uuid("abonelik_id")
      .notNull()
      .references(() => abonelikler.id),
    tutarKurus: integer("tutar_kurus").notNull(),
    durum: text("durum").notNull(), // basarili | basarisiz | iade
    iyzicoOdemeRef: text("iyzico_odeme_ref"),
    faturaNo: text("fatura_no"),
    odemeTarihi: timestamp("odeme_tarihi", { withTimezone: true }).notNull().defaultNow(),
    hamVeri: jsonb("ham_veri"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("abonelik_odemeleri_firma_idx").on(t.firmaId, t.odemeTarihi)],
);

/** iyzico webhook olayları — idempotent işleme için (aynı olay iki kez işlenmez) */
export const iyzicoOlaylari = erp.table(
  "iyzico_olaylari",
  {
    id: id(),
    olayTipi: text("olay_tipi").notNull(),
    referans: text("referans").notNull(),
    imzaGecerli: boolean("imza_gecerli").notNull(),
    hamVeri: jsonb("ham_veri").notNull(),
    islendiAt: timestamp("islendi_at", { withTimezone: true }),
    hata: text("hata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("iyzico_olaylari_uq").on(t.olayTipi, t.referans)],
);

/* ------------------------------------------------------------------ */
/*  Üyelik, roller ve izinler                                          */
/* ------------------------------------------------------------------ */

export const roller = erp.table(
  "roller",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    kod: text("kod").notNull(),
    ad: text("ad").notNull(),
    aciklama: text("aciklama"),
    sistemRolu: boolean("sistem_rolu").notNull().default(false),
    ...zamanDamgalari,
  },
  (t) => [uniqueIndex("roller_firma_kod_uq").on(t.firmaId, t.kod)],
);

export const rolIzinleri = erp.table(
  "rol_izinleri",
  {
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    rolId: uuid("rol_id")
      .notNull()
      .references(() => roller.id, { onDelete: "cascade" }),
    modul: text("modul").notNull(),
    eylem: text("eylem").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.rolId, t.modul, t.eylem] }),
    index("rol_izinleri_firma_idx").on(t.firmaId),
  ],
);

export const uyelikler = erp.table(
  "uyelikler",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    kullaniciId: text("kullanici_id")
      .notNull()
      .references(() => kullanicilar.id, { onDelete: "cascade" }),
    rolId: uuid("rol_id")
      .notNull()
      .references(() => roller.id),
    aktif: boolean("aktif").notNull().default(true),
    ...zamanDamgalari,
  },
  (t) => [
    uniqueIndex("uyelikler_firma_kullanici_uq").on(t.firmaId, t.kullaniciId),
    index("uyelikler_kullanici_idx").on(t.kullaniciId),
  ],
);

export const davetler = erp.table(
  "davetler",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    eposta: text("eposta").notNull(),
    rolId: uuid("rol_id")
      .notNull()
      .references(() => roller.id),
    tokenHash: text("token_hash").notNull().unique(),
    davetEden: text("davet_eden").references(() => kullanicilar.id),
    sonGecerlilik: timestamp("son_gecerlilik", { withTimezone: true }).notNull(),
    kabulAt: timestamp("kabul_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("davetler_firma_idx").on(t.firmaId)],
);

/* ------------------------------------------------------------------ */
/*  Denetim, KVKK, süper admin erişimi                                 */
/* ------------------------------------------------------------------ */

export const denetimKayitlari = erp.table(
  "denetim_kayitlari",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    firmaId: uuid("firma_id"),
    kullaniciId: text("kullanici_id"),
    eylem: text("eylem").notNull(),
    tablo: text("tablo"),
    kayitId: text("kayit_id"),
    eski: jsonb("eski"),
    yeni: jsonb("yeni"),
    ip: inet("ip"),
    kullaniciAjani: text("kullanici_ajani"),
    adminGoruntuleme: boolean("admin_goruntuleme").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("denetim_firma_zaman_idx").on(t.firmaId, t.createdAt),
    index("denetim_tablo_kayit_idx").on(t.tablo, t.kayitId),
  ],
);

export const kvkkOnaylari = erp.table(
  "kvkk_onaylari",
  {
    id: id(),
    kullaniciId: text("kullanici_id")
      .notNull()
      .references(() => kullanicilar.id, { onDelete: "cascade" }),
    firmaId: uuid("firma_id").references(() => firmalar.id, { onDelete: "cascade" }),
    metinTipi: text("metin_tipi").notNull(), // aydinlatma | acik_riza | kullanim_kosullari
    metinSurumu: text("metin_surumu").notNull(),
    ip: inet("ip"),
    onayAt: timestamp("onay_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("kvkk_kullanici_idx").on(t.kullaniciId)],
);

export const adminErisimKayitlari = erp.table(
  "admin_erisim_kayitlari",
  {
    id: id(),
    adminId: text("admin_id")
      .notNull()
      .references(() => kullanicilar.id),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    sebep: text("sebep").notNull(),
    ip: inet("ip"),
    baslangic: timestamp("baslangic", { withTimezone: true }).notNull().defaultNow(),
    bitis: timestamp("bitis", { withTimezone: true }).notNull(),
  },
  (t) => [index("admin_erisim_firma_idx").on(t.firmaId, t.baslangic)],
);

/** Firmanın veri dışa aktarma / hesap kapatma talepleri (KVKK) */
export const firmaTalepleri = erp.table(
  "firma_talepleri",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    tip: text("tip").notNull(), // veri_disa_aktarma | hesap_kapatma
    durum: text("durum").notNull().default("beklemede"), // beklemede | hazir | tamamlandi | iptal
    talepEden: text("talep_eden").references(() => kullanicilar.id),
    aciklama: text("aciklama"),
    tamamlandiAt: timestamp("tamamlandi_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("firma_talepleri_firma_idx").on(t.firmaId)],
);

/* ------------------------------------------------------------------ */
/*  Eklentiler, e-posta, bildirim, webhook                             */
/* ------------------------------------------------------------------ */

/** Eklenti kataloğu (global). Kod tarafındaki kayıt defteriyle eşleşir. */
export const eklentiler = erp.table("eklentiler", {
  kod: text("kod").primaryKey(),
  ad: text("ad").notNull(),
  aciklama: text("aciklama").notNull(),
  kategori: text("kategori").notNull(),
  surum: text("surum").notNull(),
  varsayilanAcik: boolean("varsayilan_acik").notNull().default(false),
  gerekliPaketler: text("gerekli_paketler").array(),
  ...zamanDamgalari,
});

export const firmaEklentileri = erp.table(
  "firma_eklentileri",
  {
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    eklentiKod: text("eklenti_kod")
      .notNull()
      .references(() => eklentiler.kod),
    aktif: boolean("aktif").notNull().default(true),
    ayarlar: jsonb("ayarlar").$type<Record<string, unknown>>().notNull().default({}),
    ...zamanDamgalari,
  },
  (t) => [primaryKey({ columns: [t.firmaId, t.eklentiKod] })],
);

export const epostaKuyrugu = erp.table(
  "eposta_kuyrugu",
  {
    id: id(),
    firmaId: uuid("firma_id").references(() => firmalar.id, { onDelete: "cascade" }),
    alici: text("alici").notNull(),
    konu: text("konu").notNull(),
    sablon: text("sablon").notNull(),
    html: text("html").notNull(),
    ekler: jsonb("ekler").$type<{ ad: string; base64: string; tur: string }[]>(),
    durum: text("durum").notNull().default("beklemede"), // beklemede | gonderiliyor | gonderildi | hata
    denemeSayisi: integer("deneme_sayisi").notNull().default(0),
    hata: text("hata"),
    sonrakiDeneme: timestamp("sonraki_deneme", { withTimezone: true }).notNull().defaultNow(),
    gonderildiAt: timestamp("gonderildi_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("eposta_kuyrugu_bekleyen_idx")
      .on(t.sonrakiDeneme)
      .where(sql`${t.durum} = 'beklemede'`),
    index("eposta_kuyrugu_firma_idx").on(t.firmaId, t.createdAt),
  ],
);

/** Firmanın kendi e-posta şablonu değişiklikleri (yoksa sistem şablonu kullanılır) */
export const epostaSablonlari = erp.table(
  "eposta_sablonlari",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    kod: text("kod").notNull(),
    konu: text("konu").notNull(),
    govde: text("govde").notNull(),
    ...zamanDamgalari,
  },
  (t) => [uniqueIndex("eposta_sablonlari_firma_kod_uq").on(t.firmaId, t.kod)],
);

export const bildirimler = erp.table(
  "bildirimler",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id, { onDelete: "cascade" }),
    baslik: text("baslik").notNull(),
    mesaj: text("mesaj").notNull(),
    baglanti: text("baglanti"),
    okunduAt: timestamp("okundu_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bildirimler_firma_kullanici_idx").on(t.firmaId, t.kullaniciId, t.createdAt)],
);

export const webhookAbonelikleri = erp.table(
  "webhook_abonelikleri",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    olaylar: text("olaylar").array().notNull(),
    gizliAnahtar: text("gizli_anahtar").notNull(),
    aktif: boolean("aktif").notNull().default(true),
    sonDurum: integer("son_durum"),
    ...zamanDamgalari,
  },
  (t) => [index("webhook_firma_idx").on(t.firmaId)],
);

/* ------------------------------------------------------------------ */
/*  Platform ayarları (süper admin): sistem e-postası, Hostinger API   */
/* ------------------------------------------------------------------ */

/**
 * Anahtar başına şifreli JSON değer. Yalnız sistem işlemleri okur (erp_app'e yetki yok);
 * sunucu ortam değişkenlerine dokunmadan süper admin panelinden ayarlanır.
 */
export const platformAyarlari = erp.table("platform_ayarlari", {
  anahtar: text("anahtar").primaryKey(),
  degerSifreli: text("deger_sifreli").notNull(),
  guncelleyenId: text("guncelleyen_id").references(() => kullanicilar.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
