import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { erp, id, softDelete, zamanDamgalari } from "./_ortak";
import { firmalar, kullanicilar } from "./platform";
import { cariler } from "./cari";
import { belgeler } from "./satis";

/**
 * Arıza ve bakım takibi (tesis / AVM yönetimi). Arıza kaydı personel tarafından açılır; kategoriye,
 * konuma (kat, mağaza, ortak alan) ve isteğe bağlı ekipmana bağlanır. Öncelik SLA hedef süresini belirler.
 * Periyodik bakım planları vadesi gelince otomatik iş emri (tur = bakim) üretir. Masraf kiracıya
 * (konumun carisi) taslak satış faturası olarak kesilebilir.
 */

const firmaRef = () =>
  uuid("firma_id")
    .notNull()
    .references(() => firmalar.id, { onDelete: "cascade" });

export const arizaKategorileri = erp.table(
  "ariza_kategorileri",
  {
    id: id(),
    firmaId: firmaRef(),
    ad: text("ad").notNull(),
    sira: integer("sira").notNull().default(0),
    aktif: boolean("aktif").notNull().default(true),
    ...zamanDamgalari,
  },
  (t) => [uniqueIndex("ariza_kategorileri_ad_uq").on(t.firmaId, sql`lower(${t.ad})`)],
);

/** Kat, mağaza, ortak alan, teknik oda… Mağazaysa kiracısı (cari) bağlanır */
export const konumlar = erp.table(
  "konumlar",
  {
    id: id(),
    firmaId: firmaRef(),
    ad: text("ad").notNull(),
    /** Kat / blok (ör. "Zemin kat", "-1") */
    kat: text("kat"),
    /** magaza | ortak_alan | teknik | diger */
    tur: text("tur").notNull().default("ortak_alan"),
    cariId: uuid("cari_id").references(() => cariler.id, { onDelete: "set null" }),
    aktif: boolean("aktif").notNull().default(true),
    ...zamanDamgalari,
  },
  (t) => [uniqueIndex("konumlar_ad_uq").on(t.firmaId, sql`lower(${t.ad})`), index("konumlar_cari_idx").on(t.firmaId, t.cariId)],
);

export const ekipmanlar = erp.table(
  "ekipmanlar",
  {
    id: id(),
    firmaId: firmaRef(),
    ad: text("ad").notNull(),
    kod: text("kod"),
    konumId: uuid("konum_id").references(() => konumlar.id, { onDelete: "set null" }),
    kategoriId: uuid("kategori_id").references(() => arizaKategorileri.id, { onDelete: "set null" }),
    marka: text("marka"),
    model: text("model"),
    seriNo: text("seri_no"),
    notlar: text("notlar"),
    aktif: boolean("aktif").notNull().default(true),
    ...zamanDamgalari,
  },
  (t) => [index("ekipmanlar_konum_idx").on(t.firmaId, t.konumId)],
);

export type BakimKontrolu = { madde: string };

export const bakimPlanlari = erp.table(
  "bakim_planlari",
  {
    id: id(),
    firmaId: firmaRef(),
    ad: text("ad").notNull(),
    aciklama: text("aciklama"),
    ekipmanId: uuid("ekipman_id").references(() => ekipmanlar.id, { onDelete: "cascade" }),
    konumId: uuid("konum_id").references(() => konumlar.id, { onDelete: "set null" }),
    kategoriId: uuid("kategori_id").references(() => arizaKategorileri.id, { onDelete: "set null" }),
    /** gun | hafta | ay | yil */
    periyotBirim: text("periyot_birim").notNull(),
    periyotAralik: integer("periyot_aralik").notNull().default(1),
    /** Bir sonraki bakımın yapılacağı gün */
    sonrakiTarih: timestamp("sonraki_tarih", { withTimezone: true }).notNull(),
    /** İş emri bakım gününden kaç gün önce açılsın */
    onceGun: integer("once_gun").notNull().default(0),
    atananKullaniciId: text("atanan_kullanici_id").references(() => kullanicilar.id, { onDelete: "set null" }),
    oncelik: text("oncelik").notNull().default("normal"),
    kontrolListesi: jsonb("kontrol_listesi").$type<BakimKontrolu[]>().notNull().default([]),
    aktif: boolean("aktif").notNull().default(true),
    sonUretimAt: timestamp("son_uretim_at", { withTimezone: true }),
    ...zamanDamgalari,
  },
  (t) => [index("bakim_planlari_vade_idx").on(t.sonrakiTarih).where(sql`${t.aktif}`)],
);

export type ArizaKontrolu = { madde: string; tamam: boolean };

export const arizalar = erp.table(
  "arizalar",
  {
    id: id(),
    firmaId: firmaRef(),
    /** ARZ-00001 */
    no: text("no").notNull(),
    /** ariza | bakim */
    tur: text("tur").notNull().default("ariza"),
    baslik: text("baslik").notNull(),
    aciklama: text("aciklama"),
    kategoriId: uuid("kategori_id").references(() => arizaKategorileri.id, { onDelete: "set null" }),
    konumId: uuid("konum_id").references(() => konumlar.id, { onDelete: "set null" }),
    ekipmanId: uuid("ekipman_id").references(() => ekipmanlar.id, { onDelete: "set null" }),
    /** Masrafın yansıtılacağı cari (varsayılan: konumun kiracısı) */
    cariId: uuid("cari_id").references(() => cariler.id, { onDelete: "set null" }),
    /** Arızayı bildiren kişi (mağaza çalışanı vb.), serbest metin */
    bildiren: text("bildiren"),
    /** dusuk | normal | yuksek | acil */
    oncelik: text("oncelik").notNull().default("normal"),
    /** acik | atandi | islemde | beklemede | cozuldu | kapandi | iptal */
    durum: text("durum").notNull().default("acik"),
    atananKullaniciId: text("atanan_kullanici_id").references(() => kullanicilar.id, { onDelete: "set null" }),
    slaHedefAt: timestamp("sla_hedef_at", { withTimezone: true }),
    slaUyariAt: timestamp("sla_uyari_at", { withTimezone: true }),
    mudahaleAt: timestamp("mudahale_at", { withTimezone: true }),
    cozulduAt: timestamp("cozuldu_at", { withTimezone: true }),
    kapandiAt: timestamp("kapandi_at", { withTimezone: true }),
    cozumNotu: text("cozum_notu"),
    /** Malzeme + işçilik, KDV hariç */
    maliyetKurus: integer("maliyet_kurus").notNull().default(0),
    faturaBelgeId: uuid("fatura_belge_id").references(() => belgeler.id, { onDelete: "set null" }),
    bakimPlanId: uuid("bakim_plan_id").references(() => bakimPlanlari.id, { onDelete: "set null" }),
    /** Bakım iş emrinin planlandığı gün */
    planlananTarih: timestamp("planlanan_tarih", { withTimezone: true }),
    kontrolListesi: jsonb("kontrol_listesi").$type<ArizaKontrolu[]>().notNull().default([]),
    olusturanId: text("olusturan_id").references(() => kullanicilar.id, { onDelete: "set null" }),
    ...zamanDamgalari,
    ...softDelete,
  },
  (t) => [
    uniqueIndex("arizalar_no_uq").on(t.firmaId, t.no),
    index("arizalar_durum_idx").on(t.firmaId, t.durum),
    index("arizalar_atanan_idx").on(t.firmaId, t.atananKullaniciId),
    index("arizalar_sla_idx").on(t.slaHedefAt).where(sql`${t.durum} IN ('acik','atandi','islemde','beklemede') AND ${t.slaUyariAt} IS NULL`),
    uniqueIndex("arizalar_bakim_uq").on(t.bakimPlanId, t.planlananTarih),
  ],
);

/** Durum değişikliği, atama ve yorumların zaman çizelgesi */
export const arizaHareketleri = erp.table(
  "ariza_hareketleri",
  {
    id: id(),
    firmaId: firmaRef(),
    arizaId: uuid("ariza_id")
      .notNull()
      .references(() => arizalar.id, { onDelete: "cascade" }),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id, { onDelete: "set null" }),
    /** olusturma | durum | atama | yorum | maliyet | fatura */
    tip: text("tip").notNull(),
    metin: text("metin").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ariza_hareketleri_ariza_idx").on(t.arizaId, t.createdAt)],
);
