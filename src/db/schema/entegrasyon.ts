import { sql } from "drizzle-orm";
import { boolean, date, index, integer, jsonb, numeric, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { erp, id, softDelete, zamanDamgalari } from "./_ortak";
import { firmalar, kullanicilar } from "./platform";
import { depolar, urunler } from "./stok";
import { belgeler } from "./satis";
import { cariler } from "./cari";

/* ======================================================================
 *  Web sitesi izleme eklentisi (site_izleme)
 * ====================================================================== */

export const izlenenSiteler = erp.table(
  "izlenen_siteler",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    ad: text("ad").notNull(),
    url: text("url").notNull(),
    /** Sayfada bulunması gereken metin (boşsa yalnız durum kodu kontrol edilir) */
    arananMetin: text("aranan_metin"),
    aktif: boolean("aktif").notNull().default(true),
    /** ayakta | cokmus | bilinmiyor */
    sonDurum: text("son_durum").notNull().default("bilinmiyor"),
    sonKod: integer("son_kod"),
    sonSureMs: integer("son_sure_ms"),
    sonHata: text("son_hata"),
    sonKontrol: timestamp("son_kontrol", { withTimezone: true }),
    durumDegisim: timestamp("durum_degisim", { withTimezone: true }),
    sslBitis: timestamp("ssl_bitis", { withTimezone: true }),
    sslUyariGonderildi: timestamp("ssl_uyari_gonderildi", { withTimezone: true }),
    ...zamanDamgalari,
    ...softDelete,
  },
  (t) => [index("izlenen_siteler_firma_idx").on(t.firmaId)],
);

export const siteKontrolleri = erp.table(
  "site_kontrolleri",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    siteId: uuid("site_id")
      .notNull()
      .references(() => izlenenSiteler.id, { onDelete: "cascade" }),
    zaman: timestamp("zaman", { withTimezone: true }).notNull().defaultNow(),
    basarili: boolean("basarili").notNull(),
    kod: integer("kod"),
    sureMs: integer("sure_ms"),
    hata: text("hata"),
  },
  (t) => [index("site_kontrolleri_site_zaman_idx").on(t.firmaId, t.siteId, t.zaman)],
);

/* ======================================================================
 *  E-ticaret (WooCommerce) eklentisi (woocommerce)
 * ====================================================================== */

export const eticaretMagazalari = erp.table(
  "eticaret_magazalari",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    platform: text("platform").notNull().default("woocommerce"),
    ad: text("ad").notNull(),
    siteUrl: text("site_url").notNull(),
    /** Eski WooCommerce kayıtları için (yeni kayıtlar kimlikSifreli kullanır). AES-256-GCM ile şifreli. */
    anahtarSifreli: text("anahtar_sifreli"),
    gizliSifreli: text("gizli_sifreli"),
    /** Kanalın tüm kimlik bilgileri (satıcı no, anahtar, gizli…) şifreli JSON olarak */
    kimlikSifreli: text("kimlik_sifreli"),
    /** Kanala özel ayarlar (ör. Shopify stok konumu) */
    ayarlar: jsonb("ayarlar").$type<Record<string, unknown>>().notNull().default({}),
    webhookGizliSifreli: text("webhook_gizli_sifreli").notNull(),
    depoId: uuid("depo_id").references(() => depolar.id),
    /** ERP → mağaza stok miktarı gönderimi */
    stokGonder: boolean("stok_gonder").notNull().default(true),
    /** ERP → mağaza satış fiyatı gönderimi */
    fiyatGonder: boolean("fiyat_gonder").notNull().default(false),
    /** Mağaza → ERP sipariş alma */
    siparisAl: boolean("siparis_al").notNull().default(true),
    /** Gelen sipariş hangi belge olarak kaydedilir: siparis (taslak) | fatura (onaylı, stoktan düşer) */
    siparisBelgeTuru: text("siparis_belge_turu").notNull().default("siparis"),
    /** İşlemleri kaydeden kullanıcı (bağlantıyı kuran) */
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    aktif: boolean("aktif").notNull().default(true),
    sonSiparisSenkron: timestamp("son_siparis_senkron", { withTimezone: true }),
    sonStokSenkron: timestamp("son_stok_senkron", { withTimezone: true }),
    sonUrunAktarim: timestamp("son_urun_aktarim", { withTimezone: true }),
    sonHata: text("son_hata"),
    sonHataAt: timestamp("son_hata_at", { withTimezone: true }),
    ...zamanDamgalari,
    ...softDelete,
  },
  (t) => [
    index("eticaret_magazalari_firma_idx").on(t.firmaId),
    // Firma başına her kanaldan bir mağaza
    uniqueIndex("eticaret_magaza_platform_uq").on(t.firmaId, t.platform).where(sql`deleted_at is null`),
  ],
);

export const eticaretUrunEslesmeleri = erp.table(
  "eticaret_urun_eslesmeleri",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    magazaId: uuid("magaza_id")
      .notNull()
      .references(() => eticaretMagazalari.id, { onDelete: "cascade" }),
    urunId: uuid("urun_id")
      .notNull()
      .references(() => urunler.id, { onDelete: "cascade" }),
    /** WooCommerce ürün kimliği; varyasyonsa üst ürünün kimliği */
    uzakUrunId: text("uzak_urun_id").notNull(),
    /** Varyasyonsuz üründe boş metin (benzersizlik kuralı NULL'larla çalışmadığı için) */
    uzakVaryasyonId: text("uzak_varyasyon_id").notNull().default(""),
    uzakSku: text("uzak_sku"),
    /** Kanala özel ek kimlik (ör. Shopify stok kalemi kimliği, Trendyol barkodu) */
    uzakEk: text("uzak_ek"),
    sonGonderilenStok: numeric("son_gonderilen_stok", { precision: 18, scale: 3 }),
    sonGonderilenFiyatKurus: integer("son_gonderilen_fiyat_kurus"),
    sonSenkron: timestamp("son_senkron", { withTimezone: true }),
    ...zamanDamgalari,
  },
  (t) => [
    uniqueIndex("eticaret_eslesme_uzak_uq").on(t.magazaId, t.uzakUrunId, t.uzakVaryasyonId),
    uniqueIndex("eticaret_eslesme_urun_uq").on(t.magazaId, t.urunId),
  ],
);

export const eticaretSiparisleri = erp.table(
  "eticaret_siparisleri",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    magazaId: uuid("magaza_id")
      .notNull()
      .references(() => eticaretMagazalari.id, { onDelete: "cascade" }),
    uzakId: text("uzak_id").notNull(),
    uzakNo: text("uzak_no"),
    uzakDurum: text("uzak_durum"),
    musteri: text("musteri"),
    toplamKurus: integer("toplam_kurus").notNull().default(0),
    tarih: timestamp("tarih", { withTimezone: true }),
    belgeId: uuid("belge_id").references(() => belgeler.id),
    cariId: uuid("cari_id").references(() => cariler.id),
    /** aktarildi | eslesmeyen_urun | hata */
    durum: text("durum").notNull().default("aktarildi"),
    not: text("not"),
    /** Kanal kesintileri (KDV dahil, kuruş). kesintiKaynagi: tahmini (mağaza ayarlarından) | gercek (kanalın hakediş kaydından) */
    komisyonKurus: integer("komisyon_kurus").notNull().default(0),
    kargoKurus: integer("kargo_kurus").notNull().default(0),
    hizmetKurus: integer("hizmet_kurus").notNull().default(0),
    hakedisKurus: integer("hakedis_kurus"),
    hakedisTarihi: date("hakedis_tarihi", { mode: "string" }),
    kesintiKaynagi: text("kesinti_kaynagi").notNull().default("tahmini"),
    /** Sipariş hazırlama: bekliyor | toplandi | paketlendi | kargolandi */
    hazirlik: text("hazirlik").notNull().default("bekliyor"),
    paketlenmeAt: timestamp("paketlenme_at", { withTimezone: true }),
    kargoFirmasi: text("kargo_firmasi"),
    takipNo: text("takip_no"),
    ...zamanDamgalari,
  },
  (t) => [
    uniqueIndex("eticaret_siparis_uzak_uq").on(t.magazaId, t.uzakId),
    index("eticaret_siparis_hazirlik_idx").on(t.firmaId, t.hazirlik),
    index("eticaret_siparis_firma_idx").on(t.firmaId, t.createdAt),
  ],
);
