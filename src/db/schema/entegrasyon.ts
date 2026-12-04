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

export type Teslimat = { ad: string; telefon: string | null; eposta: string | null; adres: string; il: string | null; ilce: string | null; postaKodu?: string | null };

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
    planlananKargoGunu: date("planlanan_kargo_gunu",{mode:"string"}),
    paketlenmeAt: timestamp("paketlenme_at", { withTimezone: true }),
    kargoFirmasi: text("kargo_firmasi"),
    takipNo: text("takip_no"),
    /** Kanalın bildirdiği teslimat adresi (kargo etiketi için) */
    teslimat: jsonb("teslimat").$type<Teslimat>(),
    /** Kargo entegrasyonu (Geliver): gönderi kimliği, etiket, takip bağlantısı, son durum, ücret */
    kargoGonderiId: text("kargo_gonderi_id"),
    kargoEtiketUrl: text("kargo_etiket_url"),
    kargoTakipUrl: text("kargo_takip_url"),
    kargoDurum: text("kargo_durum"),
    kargoUcretKurus: integer("kargo_ucret_kurus"),
    ...zamanDamgalari,
  },
  (t) => [
    uniqueIndex("eticaret_siparis_uzak_uq").on(t.magazaId, t.uzakId),
    index("eticaret_siparis_hazirlik_idx").on(t.firmaId, t.hazirlik),
    index("eticaret_siparis_firma_idx").on(t.firmaId, t.createdAt),
  ],
);

/* ======================================================================
 * Dış servis hesapları (SMS, WhatsApp, e-belge, kargo, muhasebe, yedek)
 * Firma başına servis türü başına tek hesap; kimlik bilgileri şifreli JSON.
 * ====================================================================== */

export const entegrasyonHesaplari = erp.table(
  "entegrasyon_hesaplari",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    /** netgsm | whatsapp | nilvera | yurtici | aras | mng | geliver | parasut | ticimax | ideasoft | gdrive */
    tur: text("tur").notNull(),
    kimlikSifreli: text("kimlik_sifreli").notNull(),
    ayarlar: jsonb("ayarlar").$type<Record<string, unknown>>().notNull().default({}),
    aktif: boolean("aktif").notNull().default(true),
    sonHata: text("son_hata"),
    sonHataAt: timestamp("son_hata_at", { withTimezone: true }),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    ...zamanDamgalari,
  },
  (t) => [uniqueIndex("entegrasyon_hesap_tur_uq").on(t.firmaId, t.tur)],
);

/** Giden SMS ve WhatsApp mesajları (kuyruk + geçmiş) */
export const mesajlar = erp.table(
  "mesajlar",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    /** sms | whatsapp */
    kanal: text("kanal").notNull(),
    alici: text("alici").notNull(),
    metin: text("metin").notNull(),
    /** manuel | tahsilat | kargo | ... */
    kaynak: text("kaynak").notNull().default("manuel"),
    cariId: uuid("cari_id").references(() => cariler.id),
    /** beklemede | gonderildi | hata */
    durum: text("durum").notNull().default("beklemede"),
    denemeSayisi: integer("deneme_sayisi").notNull().default(0),
    hata: text("hata"),
    saglayiciId: text("saglayici_id"),
    sonrakiDeneme: timestamp("sonraki_deneme", { withTimezone: true }).notNull().defaultNow(),
    gonderildiAt: timestamp("gonderildi_at", { withTimezone: true }),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("mesajlar_firma_idx").on(t.firmaId, t.createdAt),
    index("mesajlar_bekleyen_idx").on(t.firmaId, t.sonrakiDeneme).where(sql`${t.durum} = 'beklemede'`),
    index("mesajlar_cari_idx").on(t.cariId, t.kaynak, t.createdAt),
  ],
);

/** GİB'e iletilen e-Fatura / e-Arşiv kayıtları (satış faturası başına bir tane) */
export const eBelgeler = erp.table(
  "e_belgeler",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    belgeId: uuid("belge_id")
      .notNull()
      .references(() => belgeler.id),
    /** efatura | earsiv */
    tur: text("tur").notNull(),
    saglayici: text("saglayici").notNull().default("nilvera"),
    uuid: uuid("uuid").notNull(),
    belgeNo: text("belge_no"),
    /** gonderildi | hata | iptal */
    durum: text("durum").notNull(),
    hata: text("hata"),
    aliciEtiketi: text("alici_etiketi"),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    ...zamanDamgalari,
  },
  (t) => [uniqueIndex("e_belgeler_belge_uq").on(t.belgeId), index("e_belgeler_firma_idx").on(t.firmaId, t.createdAt)],
);

/** Müşteriye gönderilen ödeme bağlantıları (iyzico ile tahsilat) */
export const odemeLinkleri = erp.table(
  "odeme_linkleri",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    cariId: uuid("cari_id")
      .notNull()
      .references(() => cariler.id),
    tutarKurus: integer("tutar_kurus").notNull(),
    aciklama: text("aciklama"),
    /** Bağlantıdaki tahmin edilemez anahtar (yalnız özeti saklanır) */
    anahtarOzeti: text("anahtar_ozeti").notNull(),
    /** bekliyor | odendi | iptal | suresi_doldu */
    durum: text("durum").notNull().default("bekliyor"),
    saglayiciToken: text("saglayici_token"),
    oturumAdresiSifreli: text("oturum_adresi_sifreli"),
    oturumBitis: timestamp("oturum_bitis", { withTimezone: true }),
    odemeId: text("odeme_id"),
    tahsilatId: uuid("tahsilat_id"),
    sonGecerlilik: timestamp("son_gecerlilik", { withTimezone: true }).notNull(),
    odendiAt: timestamp("odendi_at", { withTimezone: true }),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    ...zamanDamgalari,
  },
  (t) => [uniqueIndex("odeme_linkleri_anahtar_uq").on(t.anahtarOzeti), index("odeme_linkleri_firma_idx").on(t.firmaId, t.createdAt)],
);

/** B2B bayi portalı: cariye özel, giriş gerektirmeyen gizli bağlantıyla sipariş ve ekstre ekranı */
export const bayiler = erp.table(
  "bayiler",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    cariId: uuid("cari_id")
      .notNull()
      .references(() => cariler.id),
    /** Liste fiyatından iskonto yüzdesi × 100 (12,5% → 1250) */
    iskontoX100: integer("iskonto_x100").notNull().default(0),
    minSiparisKurus: integer("min_siparis_kurus").notNull().default(0),
    /** Stok miktarı yerine yalnız var/yok gösterilsin mi */
    stokGizle: boolean("stok_gizle").notNull().default(true),
    aktif: boolean("aktif").notNull().default(true),
    /** Bağlantı anahtarı her yenilemede değişir (eski bağlantı geçersiz olur) */
    anahtarSurum: integer("anahtar_surum").notNull().default(1),
    anahtarOzeti: text("anahtar_ozeti").notNull(),
    sonGiris: timestamp("son_giris", { withTimezone: true }),
    kullaniciId: text("kullanici_id").references(() => kullanicilar.id),
    ...zamanDamgalari,
  },
  (t) => [uniqueIndex("bayiler_cari_uq").on(t.firmaId, t.cariId), uniqueIndex("bayiler_anahtar_uq").on(t.anahtarOzeti)],
);

/** Yapay zekâ asistanı günlük kullanım sayacı (firma başına kota) */
export const aiKullanim = erp.table(
  "ai_kullanim",
  {
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    gun: date("gun", { mode: "string" }).notNull(),
    istek: integer("istek").notNull().default(0),
    girdiToken: integer("girdi_token").notNull().default(0),
    ciktiToken: integer("cikti_token").notNull().default(0),
  },
  (t) => [uniqueIndex("ai_kullanim_firma_gun_uq").on(t.firmaId, t.gun)],
);

/* ======================================================================
 * Dış muhasebe aktarımı (Paraşüt): onaylanan faturalar kuyruğa girer, arka planda gönderilir.
 * ====================================================================== */
export const disAktarimlar = erp.table(
  "dis_aktarimlar",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    /** parasut */
    hedef: text("hedef").notNull(),
    belgeId: uuid("belge_id")
      .notNull()
      .references(() => belgeler.id, { onDelete: "cascade" }),
    /** beklemede | aktarildi | hata */
    durum: text("durum").notNull().default("beklemede"),
    uzakId: text("uzak_id"),
    hata: text("hata"),
    denemeSayisi: integer("deneme_sayisi").notNull().default(0),
    sonrakiDeneme: timestamp("sonraki_deneme", { withTimezone: true }).notNull().defaultNow(),
    aktarildiAt: timestamp("aktarildi_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("dis_aktarimlar_belge_uq").on(t.hedef, t.belgeId),
    index("dis_aktarimlar_bekleyen_idx").on(t.firmaId, t.sonrakiDeneme).where(sql`${t.durum} = 'beklemede'`),
  ],
);

/* ======================================================================
 * Bulut yedekleri (Google Drive): her gece alınan yedeklerin kaydı.
 * ====================================================================== */
export const yedekler = erp.table(
  "yedekler",
  {
    id: id(),
    firmaId: uuid("firma_id")
      .notNull()
      .references(() => firmalar.id, { onDelete: "cascade" }),
    /** google_drive */
    hedef: text("hedef").notNull(),
    dosyaAdi: text("dosya_adi").notNull(),
    uzakId: text("uzak_id"),
    boyut: integer("boyut"),
    /** basarili | hata */
    durum: text("durum").notNull(),
    hata: text("hata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("yedekler_firma_idx").on(t.firmaId, t.createdAt)],
);

/* ======================================================================
 * Pazaryerinde ürün oluşturma (listeleme): ERP ürünü → Trendyol/Hepsiburada/N11 ürün kartı
 * ====================================================================== */
export type ListelemeOzelligi = { id: string; ad: string; degerId?: string | null; deger?: string | null };

export const pazaryeriListeleri = erp.table(
  "pazaryeri_listeleri",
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
    kategoriId: text("kategori_id").notNull(),
    kategoriAdi: text("kategori_adi"),
    markaId: text("marka_id"),
    markaAdi: text("marka_adi"),
    baslik: text("baslik").notNull(),
    aciklama: text("aciklama").notNull(),
    ozellikler: jsonb("ozellikler").$type<ListelemeOzelligi[]>().notNull().default([]),
    ek: jsonb("ek").$type<Record<string, string>>().notNull().default({}),
    /** taslak | gonderildi | yayinda | hata */
    durum: text("durum").notNull().default("taslak"),
    takipId: text("takip_id"),
    hata: text("hata"),
    gonderildiAt: timestamp("gonderildi_at", { withTimezone: true }),
    ...zamanDamgalari,
  },
  (t) => [uniqueIndex("pazaryeri_listeleri_uq").on(t.magazaId, t.urunId), index("pazaryeri_listeleri_bekleyen_idx").on(t.magazaId).where(sql`${t.durum} = 'gonderildi'`)],
);
