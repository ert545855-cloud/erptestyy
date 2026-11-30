import { sql } from "drizzle-orm";
import { boolean, date, index, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { erp, id, softDelete, zamanDamgalari } from "./_ortak";
import { firmalar, kullanicilar } from "./platform";

const firmaId = () =>
  uuid("firma_id")
    .notNull()
    .references(() => firmalar.id, { onDelete: "cascade" });

export const kasaHesapTipi = erp.enum("kasa_hesap_tipi", ["kasa", "banka", "pos"]);

export const kasaHesaplari = erp.table(
  "kasa_hesaplari",
  {
    id: id(),
    firmaId: firmaId(),
    tip: kasaHesapTipi("tip").notNull(),
    ad: text("ad").notNull(),
    bankaAdi: text("banka_adi"),
    iban: text("iban"),
    paraBirimi: text("para_birimi").notNull().default("TRY"),
    aktif: boolean("aktif").notNull().default(true),
    ...zamanDamgalari,
    ...softDelete,
  },
  (t) => [index("kasa_hesaplari_firma_idx").on(t.firmaId)],
);

/** Kasa/banka hareketleri — değiştirilemez defter. tutar işaretli: giriş (+), çıkış (−) */
export const kasaHareketleri = erp.table(
  "kasa_hareketleri",
  {
    id: id(),
    firmaId: firmaId(),
    hesapId: uuid("hesap_id")
      .notNull()
      .references(() => kasaHesaplari.id),
    tarih: date("tarih", { mode: "string" }).notNull().default(sql`current_date`),
    tutarKurus: integer("tutar_kurus").notNull(),
    kaynakTip: text("kaynak_tip").notNull(), // manuel | tahsilat | odeme | pos | transfer | acilis
    kaynakId: uuid("kaynak_id"),
    aciklama: text("aciklama"),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("kasa_hareketleri_firma_hesap_tarih_idx").on(t.firmaId, t.hesapId, t.tarih)],
);
