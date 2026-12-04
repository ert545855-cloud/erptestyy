import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  numeric,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { erp, id, softDelete, zamanDamgalari } from "./_ortak";
import { firmalar, kullanicilar } from "./platform";

const firmaId = () =>
  uuid("firma_id")
    .notNull()
    .references(() => firmalar.id, { onDelete: "cascade" });

export const kdvOranlari = erp.table(
  "kdv_oranlari",
  {
    id: id(),
    firmaId: firmaId(),
    ad: text("ad").notNull(),
    /** Yüzde, tam sayı (1, 10, 20) */
    oran: integer("oran").notNull(),
    varsayilan: boolean("varsayilan").notNull().default(false),
    aktif: boolean("aktif").notNull().default(true),
    ...zamanDamgalari,
  },
  (t) => [uniqueIndex("kdv_oranlari_firma_oran_uq").on(t.firmaId, t.oran)],
);

export const birimler = erp.table(
  "birimler",
  {
    id: id(),
    firmaId: firmaId(),
    ad: text("ad").notNull(),
    kisaltma: text("kisaltma").notNull(),
    ondalikli: boolean("ondalikli").notNull().default(false),
    ...zamanDamgalari,
  },
  (t) => [uniqueIndex("birimler_firma_kisaltma_uq").on(t.firmaId, t.kisaltma)],
);

export const kategoriler = erp.table(
  "kategoriler",
  {
    id: id(),
    firmaId: firmaId(),
    ad: text("ad").notNull(),
    ustKategoriId: uuid("ust_kategori_id").references((): AnyPgColumn => kategoriler.id),
    ...zamanDamgalari,
    ...softDelete,
  },
  (t) => [index("kategoriler_firma_idx").on(t.firmaId)],
);

export const depolar = erp.table(
  "depolar",
  {
    id: id(),
    firmaId: firmaId(),
    kod: text("kod").notNull(),
    ad: text("ad").notNull(),
    adres: text("adres"),
    varsayilan: boolean("varsayilan").notNull().default(false),
    aktif: boolean("aktif").notNull().default(true),
    ...zamanDamgalari,
    ...softDelete,
  },
  (t) => [
    uniqueIndex("depolar_firma_kod_uq").on(t.firmaId, t.kod),
    uniqueIndex("depolar_firma_varsayilan_uq")
      .on(t.firmaId)
      .where(sql`${t.varsayilan} and ${t.deletedAt} is null`),
  ],
);

export const urunler = erp.table(
  "urunler",
  {
    id: id(),
    firmaId: firmaId(),
    ad: text("ad").notNull(),
    stokKodu: text("stok_kodu").notNull(),
    raf: text("raf"),
    varyant: text("varyant"),
    barkod: text("barkod"),
    kategoriId: uuid("kategori_id").references(() => kategoriler.id),
    birimId: uuid("birim_id")
      .notNull()
      .references(() => birimler.id),
    kdvOraniId: uuid("kdv_orani_id")
      .notNull()
      .references(() => kdvOranlari.id),
    alisFiyatiKurus: integer("alis_fiyati_kurus").notNull().default(0),
    satisFiyatiKurus: integer("satis_fiyati_kurus").notNull().default(0),
    /** Satış fiyatı KDV dahil mi? (perakende için genelde evet) */
    kdvDahil: boolean("kdv_dahil").notNull().default(true),
    kritikStok: numeric("kritik_stok", { precision: 18, scale: 3 }).notNull().default("0"),
    gorselUrl: text("gorsel_url"),
    aciklama: text("aciklama"),
    aktif: boolean("aktif").notNull().default(true),
    ...zamanDamgalari,
    ...softDelete,
  },
  (t) => [
    uniqueIndex("urunler_firma_stok_kodu_uq")
      .on(t.firmaId, t.stokKodu)
      .where(sql`${t.deletedAt} is null`),
    uniqueIndex("urunler_firma_barkod_uq")
      .on(t.firmaId, t.barkod)
      .where(sql`${t.barkod} is not null and ${t.deletedAt} is null`),
    index("urunler_firma_ad_idx").on(t.firmaId, t.ad),
    index("urunler_kategori_idx").on(t.kategoriId),
  ],
);

export const stokHareketTipi = erp.enum("stok_hareket_tipi", [
  "giris",
  "cikis",
  "sayim",
  "fire",
  "transfer_giris",
  "transfer_cikis",
  "satis",
  "alis",
  "satis_iade",
  "alis_iade",
]);

export const depoTransferleri = erp.table(
  "depo_transferleri",
  {
    id: id(),
    firmaId: firmaId(),
    kaynakDepoId: uuid("kaynak_depo_id")
      .notNull()
      .references(() => depolar.id),
    hedefDepoId: uuid("hedef_depo_id")
      .notNull()
      .references(() => depolar.id),
    aciklama: text("aciklama"),
    tarih: timestamp("tarih", { withTimezone: true }).notNull().defaultNow(),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("depo_transferleri_firma_idx").on(t.firmaId, t.tarih)],
);

/**
 * Stok hareketleri — değiştirilemez (append-only) defter.
 * Stok miktarı her zaman bu tablodan hesaplanır (erp.stok_bakiyeleri görünümü).
 * miktar işaretlidir: giriş (+), çıkış (−).
 */
export const stokHareketleri = erp.table(
  "stok_hareketleri",
  {
    id: id(),
    firmaId: firmaId(),
    urunId: uuid("urun_id")
      .notNull()
      .references(() => urunler.id),
    depoId: uuid("depo_id")
      .notNull()
      .references(() => depolar.id),
    tip: stokHareketTipi("tip").notNull(),
    miktar: numeric("miktar", { precision: 18, scale: 3 }).notNull(),
    birimMaliyetKurus: integer("birim_maliyet_kurus"),
    belgeId: uuid("belge_id"),
    transferId: uuid("transfer_id").references(() => depoTransferleri.id),
    aciklama: text("aciklama"),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    tarih: timestamp("tarih", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("stok_hareketleri_firma_urun_depo_idx").on(t.firmaId, t.urunId, t.depoId),
    index("stok_hareketleri_firma_tarih_idx").on(t.firmaId, t.tarih),
    index("stok_hareketleri_belge_idx").on(t.belgeId),
  ],
);
