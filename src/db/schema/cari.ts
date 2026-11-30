import { sql } from "drizzle-orm";
import { date, index, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { erp, id, softDelete, zamanDamgalari } from "./_ortak";
import { firmalar, kullanicilar } from "./platform";

const firmaId = () =>
  uuid("firma_id")
    .notNull()
    .references(() => firmalar.id, { onDelete: "cascade" });

export const cariTipi = erp.enum("cari_tipi", ["musteri", "tedarikci", "her_ikisi"]);

export const cariler = erp.table(
  "cariler",
  {
    id: id(),
    firmaId: firmaId(),
    tip: cariTipi("tip").notNull().default("musteri"),
    kod: text("kod").notNull(),
    unvan: text("unvan").notNull(),
    vergiNo: text("vergi_no"),
    tcKimlikNo: text("tc_kimlik_no"),
    vergiDairesi: text("vergi_dairesi"),
    adres: text("adres"),
    il: text("il"),
    ilce: text("ilce"),
    telefon: text("telefon"),
    eposta: text("eposta"),
    riskLimitiKurus: integer("risk_limiti_kurus"),
    vadeGun: integer("vade_gun").notNull().default(0),
    notlar: text("notlar"),
    ...zamanDamgalari,
    ...softDelete,
  },
  (t) => [
    uniqueIndex("cariler_firma_kod_uq").on(t.firmaId, t.kod).where(sql`${t.deletedAt} is null`),
    index("cariler_firma_unvan_idx").on(t.firmaId, t.unvan),
    index("cariler_firma_vergi_idx").on(t.firmaId, t.vergiNo),
  ],
);

export const cariHareketTipi = erp.enum("cari_hareket_tipi", [
  "devir",
  "satis_faturasi",
  "alis_faturasi",
  "satis_iade",
  "alis_iade",
  "tahsilat",
  "odeme",
  "duzeltme",
]);

/**
 * Cari hareketler — değiştirilemez defter.
 * borc: cari bize borçlandı (satış faturası, ödeme yaptık)
 * alacak: cari alacaklandı (tahsilat, alış faturası)
 * Bakiye = Σ borc − Σ alacak  (pozitif → müşteri bize borçlu)
 */
export const cariHareketler = erp.table(
  "cari_hareketler",
  {
    id: id(),
    firmaId: firmaId(),
    cariId: uuid("cari_id")
      .notNull()
      .references(() => cariler.id),
    tip: cariHareketTipi("tip").notNull(),
    tarih: date("tarih", { mode: "string" }).notNull().default(sql`current_date`),
    vadeTarihi: date("vade_tarihi", { mode: "string" }),
    borcKurus: integer("borc_kurus").notNull().default(0),
    alacakKurus: integer("alacak_kurus").notNull().default(0),
    belgeId: uuid("belge_id"),
    tahsilatOdemeId: uuid("tahsilat_odeme_id"),
    aciklama: text("aciklama"),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("cari_hareketler_firma_cari_tarih_idx").on(t.firmaId, t.cariId, t.tarih),
    index("cari_hareketler_vade_idx").on(t.firmaId, t.vadeTarihi),
  ],
);

export const odemeYontemi = erp.enum("odeme_yontemi", ["nakit", "havale", "kredi_karti", "cek"]);

export const tahsilatOdemeler = erp.table(
  "tahsilat_odemeler",
  {
    id: id(),
    firmaId: firmaId(),
    cariId: uuid("cari_id")
      .notNull()
      .references(() => cariler.id),
    yon: text("yon").notNull(), // tahsilat | odeme
    yontem: odemeYontemi("yontem").notNull(),
    tutarKurus: integer("tutar_kurus").notNull(),
    tarih: date("tarih", { mode: "string" }).notNull().default(sql`current_date`),
    kasaHesapId: uuid("kasa_hesap_id"),
    cekNo: text("cek_no"),
    cekVade: date("cek_vade", { mode: "string" }),
    aciklama: text("aciklama"),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    ...zamanDamgalari,
    ...softDelete,
  },
  (t) => [index("tahsilat_odemeler_firma_tarih_idx").on(t.firmaId, t.tarih)],
);
