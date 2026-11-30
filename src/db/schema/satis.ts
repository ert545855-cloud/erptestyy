import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  numeric,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { erp, id, softDelete, zamanDamgalari } from "./_ortak";
import { firmalar, kullanicilar } from "./platform";
import { cariler } from "./cari";
import { depolar, urunler } from "./stok";

const firmaId = () =>
  uuid("firma_id")
    .notNull()
    .references(() => firmalar.id, { onDelete: "cascade" });

export const belgeTuru = erp.enum("belge_turu", ["teklif", "siparis", "irsaliye", "fatura"]);
export const belgeYonu = erp.enum("belge_yonu", ["satis", "alis"]);
export const belgeDurumu = erp.enum("belge_durumu", [
  "taslak",
  "onaylandi",
  "donusturuldu",
  "iptal",
]);

/**
 * Teklif → sipariş → irsaliye → fatura akışındaki tüm belgeler tek tabloda.
 * kaynak_belge_id ile zincir kurulur.
 */
export const belgeler = erp.table(
  "belgeler",
  {
    id: id(),
    firmaId: firmaId(),
    tur: belgeTuru("tur").notNull(),
    yon: belgeYonu("yon").notNull(),
    belgeNo: text("belge_no").notNull(),
    cariId: uuid("cari_id").references(() => cariler.id),
    depoId: uuid("depo_id").references(() => depolar.id),
    tarih: date("tarih", { mode: "string" }).notNull().default(sql`current_date`),
    vadeTarihi: date("vade_tarihi", { mode: "string" }),
    durum: belgeDurumu("durum").notNull().default("taslak"),
    kaynakBelgeId: uuid("kaynak_belge_id").references((): AnyPgColumn => belgeler.id),
    araToplamKurus: integer("ara_toplam_kurus").notNull().default(0),
    iskontoKurus: integer("iskonto_kurus").notNull().default(0),
    kdvToplamKurus: integer("kdv_toplam_kurus").notNull().default(0),
    genelToplamKurus: integer("genel_toplam_kurus").notNull().default(0),
    posSatisi: boolean("pos_satisi").notNull().default(false),
    /** İstemcinin ürettiği tekil anahtar (internetsiz POS satışının iki kez yazılmaması için) */
    istemciAnahtari: text("istemci_anahtari"),
    notlar: text("notlar"),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    ...zamanDamgalari,
    ...softDelete,
  },
  (t) => [
    uniqueIndex("belgeler_firma_no_uq").on(t.firmaId, t.tur, t.yon, t.belgeNo),
    uniqueIndex("belgeler_istemci_anahtari_uq").on(t.firmaId, t.istemciAnahtari).where(sql`${t.istemciAnahtari} is not null`),
    index("belgeler_firma_tarih_idx").on(t.firmaId, t.tur, t.yon, t.tarih),
    index("belgeler_cari_idx").on(t.firmaId, t.cariId),
    index("belgeler_kaynak_idx").on(t.kaynakBelgeId),
  ],
);

export const belgeSatirlari = erp.table(
  "belge_satirlari",
  {
    id: id(),
    firmaId: firmaId(),
    belgeId: uuid("belge_id")
      .notNull()
      .references(() => belgeler.id, { onDelete: "cascade" }),
    sira: integer("sira").notNull(),
    urunId: uuid("urun_id").references(() => urunler.id),
    aciklama: text("aciklama").notNull(),
    miktar: numeric("miktar", { precision: 18, scale: 3 }).notNull(),
    birim: text("birim").notNull().default("adet"),
    /** KDV hariç birim fiyat, kuruş */
    birimFiyatKurus: integer("birim_fiyat_kurus").notNull(),
    /** İskonto yüzdesi × 100 (ör. 12,5% → 1250) */
    iskontoYuzdeX100: integer("iskonto_yuzde_x100").notNull().default(0),
    kdvOrani: integer("kdv_orani").notNull(),
    tutarKurus: integer("tutar_kurus").notNull(),
    kdvTutariKurus: integer("kdv_tutari_kurus").notNull(),
  },
  (t) => [index("belge_satirlari_belge_idx").on(t.belgeId), index("belge_satirlari_urun_idx").on(t.firmaId, t.urunId)],
);

/** Belge numarası sayaçları: SF-2026-000001 gibi */
export const belgeNumaraSayaclari = erp.table(
  "belge_numara_sayaclari",
  {
    firmaId: firmaId(),
    tur: belgeTuru("tur").notNull(),
    yon: belgeYonu("yon").notNull(),
    yil: integer("yil").notNull(),
    sonNo: integer("son_no").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.firmaId, t.tur, t.yon, t.yil] })],
);
