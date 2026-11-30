CREATE SCHEMA "erp";
--> statement-breakpoint
CREATE TYPE "erp"."abonelik_durumu" AS ENUM('deneme', 'aktif', 'gecikmede', 'salt_okunur', 'iptal');--> statement-breakpoint
CREATE TYPE "erp"."firma_durumu" AS ENUM('aktif', 'salt_okunur', 'askida', 'kapatildi');--> statement-breakpoint
CREATE TYPE "erp"."odeme_periyodu" AS ENUM('aylik', 'yillik');--> statement-breakpoint
CREATE TYPE "erp"."stok_hareket_tipi" AS ENUM('giris', 'cikis', 'sayim', 'fire', 'transfer_giris', 'transfer_cikis', 'satis', 'alis', 'satis_iade', 'alis_iade');--> statement-breakpoint
CREATE TYPE "erp"."cari_hareket_tipi" AS ENUM('devir', 'satis_faturasi', 'alis_faturasi', 'satis_iade', 'alis_iade', 'tahsilat', 'odeme', 'duzeltme');--> statement-breakpoint
CREATE TYPE "erp"."cari_tipi" AS ENUM('musteri', 'tedarikci', 'her_ikisi');--> statement-breakpoint
CREATE TYPE "erp"."odeme_yontemi" AS ENUM('nakit', 'havale', 'kredi_karti', 'cek');--> statement-breakpoint
CREATE TYPE "erp"."belge_durumu" AS ENUM('taslak', 'onaylandi', 'donusturuldu', 'iptal');--> statement-breakpoint
CREATE TYPE "erp"."belge_turu" AS ENUM('teklif', 'siparis', 'irsaliye', 'fatura');--> statement-breakpoint
CREATE TYPE "erp"."belge_yonu" AS ENUM('satis', 'alis');--> statement-breakpoint
CREATE TYPE "erp"."kasa_hesap_tipi" AS ENUM('kasa', 'banka', 'pos');--> statement-breakpoint
CREATE TABLE "erp"."abonelik_odemeleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"abonelik_id" uuid NOT NULL,
	"tutar_kurus" integer NOT NULL,
	"durum" text NOT NULL,
	"iyzico_odeme_ref" text,
	"fatura_no" text,
	"odeme_tarihi" timestamp with time zone DEFAULT now() NOT NULL,
	"ham_veri" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."abonelikler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"paket_id" uuid NOT NULL,
	"durum" "erp"."abonelik_durumu" DEFAULT 'deneme' NOT NULL,
	"periyot" "erp"."odeme_periyodu" DEFAULT 'aylik' NOT NULL,
	"deneme_bitis" timestamp with time zone,
	"donem_baslangic" timestamp with time zone,
	"donem_bitis" timestamp with time zone,
	"ek_sure_bitis" timestamp with time zone,
	"son_uyari_at" timestamp with time zone,
	"iyzico_abonelik_ref" text,
	"iyzico_musteri_ref" text,
	"iptal_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."admin_erisim_kayitlari" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_id" text NOT NULL,
	"firma_id" uuid NOT NULL,
	"sebep" text NOT NULL,
	"ip" "inet",
	"baslangic" timestamp with time zone DEFAULT now() NOT NULL,
	"bitis" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."bildirimler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"kullanici_id" text,
	"baslik" text NOT NULL,
	"mesaj" text NOT NULL,
	"baglanti" text,
	"okundu_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."davetler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"eposta" text NOT NULL,
	"rol_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"davet_eden" text,
	"son_gecerlilik" timestamp with time zone NOT NULL,
	"kabul_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "davetler_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "erp"."denetim_kayitlari" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"firma_id" uuid,
	"kullanici_id" text,
	"eylem" text NOT NULL,
	"tablo" text,
	"kayit_id" text,
	"eski" jsonb,
	"yeni" jsonb,
	"ip" "inet",
	"kullanici_ajani" text,
	"admin_goruntuleme" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."dogrulamalar" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."eklentiler" (
	"kod" text PRIMARY KEY NOT NULL,
	"ad" text NOT NULL,
	"aciklama" text NOT NULL,
	"kategori" text NOT NULL,
	"surum" text NOT NULL,
	"varsayilan_acik" boolean DEFAULT false NOT NULL,
	"gerekli_paketler" text[],
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."eposta_kuyrugu" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid,
	"alici" text NOT NULL,
	"konu" text NOT NULL,
	"sablon" text NOT NULL,
	"html" text NOT NULL,
	"ekler" jsonb,
	"durum" text DEFAULT 'beklemede' NOT NULL,
	"deneme_sayisi" integer DEFAULT 0 NOT NULL,
	"hata" text,
	"sonraki_deneme" timestamp with time zone DEFAULT now() NOT NULL,
	"gonderildi_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."eposta_sablonlari" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"kod" text NOT NULL,
	"konu" text NOT NULL,
	"govde" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."firma_ayarlari" (
	"firma_id" uuid PRIMARY KEY NOT NULL,
	"tema" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"belge_onekleri" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"varsayilan_depo_id" uuid,
	"smtp" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."firma_eklentileri" (
	"firma_id" uuid NOT NULL,
	"eklenti_kod" text NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"ayarlar" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "firma_eklentileri_firma_id_eklenti_kod_pk" PRIMARY KEY("firma_id","eklenti_kod")
);
--> statement-breakpoint
CREATE TABLE "erp"."firma_talepleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"tip" text NOT NULL,
	"durum" text DEFAULT 'beklemede' NOT NULL,
	"talep_eden" text,
	"aciklama" text,
	"tamamlandi_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."firmalar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ad" text NOT NULL,
	"alt_alan_adi" text NOT NULL,
	"vergi_no" text,
	"vergi_dairesi" text,
	"adres" text,
	"telefon" text,
	"eposta" text,
	"logo_url" text,
	"durum" "erp"."firma_durumu" DEFAULT 'aktif' NOT NULL,
	"askiya_alma_sebebi" text,
	"kapatma_talebi_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "erp"."hesaplar" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."iyzico_olaylari" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"olay_tipi" text NOT NULL,
	"referans" text NOT NULL,
	"imza_gecerli" boolean NOT NULL,
	"ham_veri" jsonb NOT NULL,
	"islendi_at" timestamp with time zone,
	"hata" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."kullanicilar" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"telefon" text,
	"super_admin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."kvkk_onaylari" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kullanici_id" text NOT NULL,
	"firma_id" uuid,
	"metin_tipi" text NOT NULL,
	"metin_surumu" text NOT NULL,
	"ip" "inet",
	"onay_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."oturumlar" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oturumlar_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "erp"."paketler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kod" text NOT NULL,
	"ad" text NOT NULL,
	"aciklama" text,
	"aylik_fiyat_kurus" integer NOT NULL,
	"yillik_fiyat_kurus" integer NOT NULL,
	"kullanici_limiti" integer,
	"urun_limiti" integer,
	"depo_limiti" integer,
	"moduller" text[] DEFAULT '{}'::text[] NOT NULL,
	"ozellikler" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"iyzico_aylik_plan_ref" text,
	"iyzico_yillik_plan_ref" text,
	"aktif" boolean DEFAULT true NOT NULL,
	"sira" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "paketler_kod_unique" UNIQUE("kod")
);
--> statement-breakpoint
CREATE TABLE "erp"."rol_izinleri" (
	"firma_id" uuid NOT NULL,
	"rol_id" uuid NOT NULL,
	"modul" text NOT NULL,
	"eylem" text NOT NULL,
	CONSTRAINT "rol_izinleri_rol_id_modul_eylem_pk" PRIMARY KEY("rol_id","modul","eylem")
);
--> statement-breakpoint
CREATE TABLE "erp"."roller" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"kod" text NOT NULL,
	"ad" text NOT NULL,
	"aciklama" text,
	"sistem_rolu" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."uyelikler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"kullanici_id" text NOT NULL,
	"rol_id" uuid NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."webhook_abonelikleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"url" text NOT NULL,
	"olaylar" text[] NOT NULL,
	"gizli_anahtar" text NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"son_durum" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."birimler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"ad" text NOT NULL,
	"kisaltma" text NOT NULL,
	"ondalikli" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."depo_transferleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"kaynak_depo_id" uuid NOT NULL,
	"hedef_depo_id" uuid NOT NULL,
	"aciklama" text,
	"tarih" timestamp with time zone DEFAULT now() NOT NULL,
	"kullanici_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."depolar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"kod" text NOT NULL,
	"ad" text NOT NULL,
	"adres" text,
	"varsayilan" boolean DEFAULT false NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "erp"."kategoriler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"ad" text NOT NULL,
	"ust_kategori_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "erp"."kdv_oranlari" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"ad" text NOT NULL,
	"oran" integer NOT NULL,
	"varsayilan" boolean DEFAULT false NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."stok_hareketleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"urun_id" uuid NOT NULL,
	"depo_id" uuid NOT NULL,
	"tip" "erp"."stok_hareket_tipi" NOT NULL,
	"miktar" numeric(18, 3) NOT NULL,
	"birim_maliyet_kurus" integer,
	"belge_id" uuid,
	"transfer_id" uuid,
	"aciklama" text,
	"kullanici_id" text,
	"tarih" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."urunler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"ad" text NOT NULL,
	"stok_kodu" text NOT NULL,
	"barkod" text,
	"kategori_id" uuid,
	"birim_id" uuid NOT NULL,
	"kdv_orani_id" uuid NOT NULL,
	"alis_fiyati_kurus" integer DEFAULT 0 NOT NULL,
	"satis_fiyati_kurus" integer DEFAULT 0 NOT NULL,
	"kdv_dahil" boolean DEFAULT true NOT NULL,
	"kritik_stok" numeric(18, 3) DEFAULT '0' NOT NULL,
	"gorsel_url" text,
	"aciklama" text,
	"aktif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "erp"."cari_hareketler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"cari_id" uuid NOT NULL,
	"tip" "erp"."cari_hareket_tipi" NOT NULL,
	"tarih" date DEFAULT current_date NOT NULL,
	"vade_tarihi" date,
	"borc_kurus" integer DEFAULT 0 NOT NULL,
	"alacak_kurus" integer DEFAULT 0 NOT NULL,
	"belge_id" uuid,
	"tahsilat_odeme_id" uuid,
	"aciklama" text,
	"kullanici_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."cariler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"tip" "erp"."cari_tipi" DEFAULT 'musteri' NOT NULL,
	"kod" text NOT NULL,
	"unvan" text NOT NULL,
	"vergi_no" text,
	"tc_kimlik_no" text,
	"vergi_dairesi" text,
	"adres" text,
	"il" text,
	"ilce" text,
	"telefon" text,
	"eposta" text,
	"risk_limiti_kurus" integer,
	"vade_gun" integer DEFAULT 0 NOT NULL,
	"notlar" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "erp"."tahsilat_odemeler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"cari_id" uuid NOT NULL,
	"yon" text NOT NULL,
	"yontem" "erp"."odeme_yontemi" NOT NULL,
	"tutar_kurus" integer NOT NULL,
	"tarih" date DEFAULT current_date NOT NULL,
	"kasa_hesap_id" uuid,
	"cek_no" text,
	"cek_vade" date,
	"aciklama" text,
	"kullanici_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "erp"."belge_numara_sayaclari" (
	"firma_id" uuid NOT NULL,
	"tur" "erp"."belge_turu" NOT NULL,
	"yon" "erp"."belge_yonu" NOT NULL,
	"yil" integer NOT NULL,
	"son_no" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "belge_numara_sayaclari_firma_id_tur_yon_yil_pk" PRIMARY KEY("firma_id","tur","yon","yil")
);
--> statement-breakpoint
CREATE TABLE "erp"."belge_satirlari" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"belge_id" uuid NOT NULL,
	"sira" integer NOT NULL,
	"urun_id" uuid,
	"aciklama" text NOT NULL,
	"miktar" numeric(18, 3) NOT NULL,
	"birim" text DEFAULT 'adet' NOT NULL,
	"birim_fiyat_kurus" integer NOT NULL,
	"iskonto_yuzde_x100" integer DEFAULT 0 NOT NULL,
	"kdv_orani" integer NOT NULL,
	"tutar_kurus" integer NOT NULL,
	"kdv_tutari_kurus" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."belgeler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"tur" "erp"."belge_turu" NOT NULL,
	"yon" "erp"."belge_yonu" NOT NULL,
	"belge_no" text NOT NULL,
	"cari_id" uuid,
	"depo_id" uuid,
	"tarih" date DEFAULT current_date NOT NULL,
	"vade_tarihi" date,
	"durum" "erp"."belge_durumu" DEFAULT 'taslak' NOT NULL,
	"kaynak_belge_id" uuid,
	"ara_toplam_kurus" integer DEFAULT 0 NOT NULL,
	"iskonto_kurus" integer DEFAULT 0 NOT NULL,
	"kdv_toplam_kurus" integer DEFAULT 0 NOT NULL,
	"genel_toplam_kurus" integer DEFAULT 0 NOT NULL,
	"pos_satisi" boolean DEFAULT false NOT NULL,
	"notlar" text,
	"kullanici_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "erp"."kasa_hareketleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"hesap_id" uuid NOT NULL,
	"tarih" date DEFAULT current_date NOT NULL,
	"tutar_kurus" integer NOT NULL,
	"kaynak_tip" text NOT NULL,
	"kaynak_id" uuid,
	"aciklama" text,
	"kullanici_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."kasa_hesaplari" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"tip" "erp"."kasa_hesap_tipi" NOT NULL,
	"ad" text NOT NULL,
	"banka_adi" text,
	"iban" text,
	"para_birimi" text DEFAULT 'TRY' NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "erp"."abonelik_odemeleri" ADD CONSTRAINT "abonelik_odemeleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."abonelik_odemeleri" ADD CONSTRAINT "abonelik_odemeleri_abonelik_id_abonelikler_id_fk" FOREIGN KEY ("abonelik_id") REFERENCES "erp"."abonelikler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."abonelikler" ADD CONSTRAINT "abonelikler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."abonelikler" ADD CONSTRAINT "abonelikler_paket_id_paketler_id_fk" FOREIGN KEY ("paket_id") REFERENCES "erp"."paketler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."admin_erisim_kayitlari" ADD CONSTRAINT "admin_erisim_kayitlari_admin_id_kullanicilar_id_fk" FOREIGN KEY ("admin_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."admin_erisim_kayitlari" ADD CONSTRAINT "admin_erisim_kayitlari_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."bildirimler" ADD CONSTRAINT "bildirimler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."bildirimler" ADD CONSTRAINT "bildirimler_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."davetler" ADD CONSTRAINT "davetler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."davetler" ADD CONSTRAINT "davetler_rol_id_roller_id_fk" FOREIGN KEY ("rol_id") REFERENCES "erp"."roller"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."davetler" ADD CONSTRAINT "davetler_davet_eden_kullanicilar_id_fk" FOREIGN KEY ("davet_eden") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."eposta_kuyrugu" ADD CONSTRAINT "eposta_kuyrugu_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."eposta_sablonlari" ADD CONSTRAINT "eposta_sablonlari_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."firma_ayarlari" ADD CONSTRAINT "firma_ayarlari_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."firma_eklentileri" ADD CONSTRAINT "firma_eklentileri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."firma_eklentileri" ADD CONSTRAINT "firma_eklentileri_eklenti_kod_eklentiler_kod_fk" FOREIGN KEY ("eklenti_kod") REFERENCES "erp"."eklentiler"("kod") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."firma_talepleri" ADD CONSTRAINT "firma_talepleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."firma_talepleri" ADD CONSTRAINT "firma_talepleri_talep_eden_kullanicilar_id_fk" FOREIGN KEY ("talep_eden") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."hesaplar" ADD CONSTRAINT "hesaplar_user_id_kullanicilar_id_fk" FOREIGN KEY ("user_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."kvkk_onaylari" ADD CONSTRAINT "kvkk_onaylari_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."kvkk_onaylari" ADD CONSTRAINT "kvkk_onaylari_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."oturumlar" ADD CONSTRAINT "oturumlar_user_id_kullanicilar_id_fk" FOREIGN KEY ("user_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."rol_izinleri" ADD CONSTRAINT "rol_izinleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."rol_izinleri" ADD CONSTRAINT "rol_izinleri_rol_id_roller_id_fk" FOREIGN KEY ("rol_id") REFERENCES "erp"."roller"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."roller" ADD CONSTRAINT "roller_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."uyelikler" ADD CONSTRAINT "uyelikler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."uyelikler" ADD CONSTRAINT "uyelikler_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."uyelikler" ADD CONSTRAINT "uyelikler_rol_id_roller_id_fk" FOREIGN KEY ("rol_id") REFERENCES "erp"."roller"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."webhook_abonelikleri" ADD CONSTRAINT "webhook_abonelikleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."birimler" ADD CONSTRAINT "birimler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."depo_transferleri" ADD CONSTRAINT "depo_transferleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."depo_transferleri" ADD CONSTRAINT "depo_transferleri_kaynak_depo_id_depolar_id_fk" FOREIGN KEY ("kaynak_depo_id") REFERENCES "erp"."depolar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."depo_transferleri" ADD CONSTRAINT "depo_transferleri_hedef_depo_id_depolar_id_fk" FOREIGN KEY ("hedef_depo_id") REFERENCES "erp"."depolar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."depo_transferleri" ADD CONSTRAINT "depo_transferleri_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."depolar" ADD CONSTRAINT "depolar_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."kategoriler" ADD CONSTRAINT "kategoriler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."kategoriler" ADD CONSTRAINT "kategoriler_ust_kategori_id_kategoriler_id_fk" FOREIGN KEY ("ust_kategori_id") REFERENCES "erp"."kategoriler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."kdv_oranlari" ADD CONSTRAINT "kdv_oranlari_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."stok_hareketleri" ADD CONSTRAINT "stok_hareketleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."stok_hareketleri" ADD CONSTRAINT "stok_hareketleri_urun_id_urunler_id_fk" FOREIGN KEY ("urun_id") REFERENCES "erp"."urunler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."stok_hareketleri" ADD CONSTRAINT "stok_hareketleri_depo_id_depolar_id_fk" FOREIGN KEY ("depo_id") REFERENCES "erp"."depolar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."stok_hareketleri" ADD CONSTRAINT "stok_hareketleri_transfer_id_depo_transferleri_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "erp"."depo_transferleri"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."stok_hareketleri" ADD CONSTRAINT "stok_hareketleri_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."urunler" ADD CONSTRAINT "urunler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."urunler" ADD CONSTRAINT "urunler_kategori_id_kategoriler_id_fk" FOREIGN KEY ("kategori_id") REFERENCES "erp"."kategoriler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."urunler" ADD CONSTRAINT "urunler_birim_id_birimler_id_fk" FOREIGN KEY ("birim_id") REFERENCES "erp"."birimler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."urunler" ADD CONSTRAINT "urunler_kdv_orani_id_kdv_oranlari_id_fk" FOREIGN KEY ("kdv_orani_id") REFERENCES "erp"."kdv_oranlari"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."cari_hareketler" ADD CONSTRAINT "cari_hareketler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."cari_hareketler" ADD CONSTRAINT "cari_hareketler_cari_id_cariler_id_fk" FOREIGN KEY ("cari_id") REFERENCES "erp"."cariler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."cari_hareketler" ADD CONSTRAINT "cari_hareketler_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."cariler" ADD CONSTRAINT "cariler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."tahsilat_odemeler" ADD CONSTRAINT "tahsilat_odemeler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."tahsilat_odemeler" ADD CONSTRAINT "tahsilat_odemeler_cari_id_cariler_id_fk" FOREIGN KEY ("cari_id") REFERENCES "erp"."cariler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."tahsilat_odemeler" ADD CONSTRAINT "tahsilat_odemeler_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."belge_numara_sayaclari" ADD CONSTRAINT "belge_numara_sayaclari_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."belge_satirlari" ADD CONSTRAINT "belge_satirlari_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."belge_satirlari" ADD CONSTRAINT "belge_satirlari_belge_id_belgeler_id_fk" FOREIGN KEY ("belge_id") REFERENCES "erp"."belgeler"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."belge_satirlari" ADD CONSTRAINT "belge_satirlari_urun_id_urunler_id_fk" FOREIGN KEY ("urun_id") REFERENCES "erp"."urunler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."belgeler" ADD CONSTRAINT "belgeler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."belgeler" ADD CONSTRAINT "belgeler_cari_id_cariler_id_fk" FOREIGN KEY ("cari_id") REFERENCES "erp"."cariler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."belgeler" ADD CONSTRAINT "belgeler_depo_id_depolar_id_fk" FOREIGN KEY ("depo_id") REFERENCES "erp"."depolar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."belgeler" ADD CONSTRAINT "belgeler_kaynak_belge_id_belgeler_id_fk" FOREIGN KEY ("kaynak_belge_id") REFERENCES "erp"."belgeler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."belgeler" ADD CONSTRAINT "belgeler_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."kasa_hareketleri" ADD CONSTRAINT "kasa_hareketleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."kasa_hareketleri" ADD CONSTRAINT "kasa_hareketleri_hesap_id_kasa_hesaplari_id_fk" FOREIGN KEY ("hesap_id") REFERENCES "erp"."kasa_hesaplari"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."kasa_hareketleri" ADD CONSTRAINT "kasa_hareketleri_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."kasa_hesaplari" ADD CONSTRAINT "kasa_hesaplari_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "abonelik_odemeleri_firma_idx" ON "erp"."abonelik_odemeleri" USING btree ("firma_id","odeme_tarihi");--> statement-breakpoint
CREATE UNIQUE INDEX "abonelikler_firma_uq" ON "erp"."abonelikler" USING btree ("firma_id");--> statement-breakpoint
CREATE INDEX "abonelikler_durum_idx" ON "erp"."abonelikler" USING btree ("durum");--> statement-breakpoint
CREATE UNIQUE INDEX "abonelikler_iyzico_uq" ON "erp"."abonelikler" USING btree ("iyzico_abonelik_ref");--> statement-breakpoint
CREATE INDEX "admin_erisim_firma_idx" ON "erp"."admin_erisim_kayitlari" USING btree ("firma_id","baslangic");--> statement-breakpoint
CREATE INDEX "bildirimler_firma_kullanici_idx" ON "erp"."bildirimler" USING btree ("firma_id","kullanici_id","created_at");--> statement-breakpoint
CREATE INDEX "davetler_firma_idx" ON "erp"."davetler" USING btree ("firma_id");--> statement-breakpoint
CREATE INDEX "denetim_firma_zaman_idx" ON "erp"."denetim_kayitlari" USING btree ("firma_id","created_at");--> statement-breakpoint
CREATE INDEX "denetim_tablo_kayit_idx" ON "erp"."denetim_kayitlari" USING btree ("tablo","kayit_id");--> statement-breakpoint
CREATE INDEX "dogrulamalar_identifier_idx" ON "erp"."dogrulamalar" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "eposta_kuyrugu_bekleyen_idx" ON "erp"."eposta_kuyrugu" USING btree ("sonraki_deneme") WHERE "erp"."eposta_kuyrugu"."durum" = 'beklemede';--> statement-breakpoint
CREATE INDEX "eposta_kuyrugu_firma_idx" ON "erp"."eposta_kuyrugu" USING btree ("firma_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "eposta_sablonlari_firma_kod_uq" ON "erp"."eposta_sablonlari" USING btree ("firma_id","kod");--> statement-breakpoint
CREATE INDEX "firma_talepleri_firma_idx" ON "erp"."firma_talepleri" USING btree ("firma_id");--> statement-breakpoint
CREATE UNIQUE INDEX "firmalar_alt_alan_adi_uq" ON "erp"."firmalar" USING btree (lower("alt_alan_adi"));--> statement-breakpoint
CREATE INDEX "firmalar_durum_idx" ON "erp"."firmalar" USING btree ("durum");--> statement-breakpoint
CREATE INDEX "hesaplar_user_idx" ON "erp"."hesaplar" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "iyzico_olaylari_uq" ON "erp"."iyzico_olaylari" USING btree ("olay_tipi","referans");--> statement-breakpoint
CREATE UNIQUE INDEX "kullanicilar_email_uq" ON "erp"."kullanicilar" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "kvkk_kullanici_idx" ON "erp"."kvkk_onaylari" USING btree ("kullanici_id");--> statement-breakpoint
CREATE INDEX "oturumlar_user_idx" ON "erp"."oturumlar" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "rol_izinleri_firma_idx" ON "erp"."rol_izinleri" USING btree ("firma_id");--> statement-breakpoint
CREATE UNIQUE INDEX "roller_firma_kod_uq" ON "erp"."roller" USING btree ("firma_id","kod");--> statement-breakpoint
CREATE UNIQUE INDEX "uyelikler_firma_kullanici_uq" ON "erp"."uyelikler" USING btree ("firma_id","kullanici_id");--> statement-breakpoint
CREATE INDEX "uyelikler_kullanici_idx" ON "erp"."uyelikler" USING btree ("kullanici_id");--> statement-breakpoint
CREATE INDEX "webhook_firma_idx" ON "erp"."webhook_abonelikleri" USING btree ("firma_id");--> statement-breakpoint
CREATE UNIQUE INDEX "birimler_firma_kisaltma_uq" ON "erp"."birimler" USING btree ("firma_id","kisaltma");--> statement-breakpoint
CREATE INDEX "depo_transferleri_firma_idx" ON "erp"."depo_transferleri" USING btree ("firma_id","tarih");--> statement-breakpoint
CREATE UNIQUE INDEX "depolar_firma_kod_uq" ON "erp"."depolar" USING btree ("firma_id","kod");--> statement-breakpoint
CREATE UNIQUE INDEX "depolar_firma_varsayilan_uq" ON "erp"."depolar" USING btree ("firma_id") WHERE "erp"."depolar"."varsayilan" and "erp"."depolar"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "kategoriler_firma_idx" ON "erp"."kategoriler" USING btree ("firma_id");--> statement-breakpoint
CREATE UNIQUE INDEX "kdv_oranlari_firma_oran_uq" ON "erp"."kdv_oranlari" USING btree ("firma_id","oran");--> statement-breakpoint
CREATE INDEX "stok_hareketleri_firma_urun_depo_idx" ON "erp"."stok_hareketleri" USING btree ("firma_id","urun_id","depo_id");--> statement-breakpoint
CREATE INDEX "stok_hareketleri_firma_tarih_idx" ON "erp"."stok_hareketleri" USING btree ("firma_id","tarih");--> statement-breakpoint
CREATE INDEX "stok_hareketleri_belge_idx" ON "erp"."stok_hareketleri" USING btree ("belge_id");--> statement-breakpoint
CREATE UNIQUE INDEX "urunler_firma_stok_kodu_uq" ON "erp"."urunler" USING btree ("firma_id","stok_kodu") WHERE "erp"."urunler"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "urunler_firma_barkod_uq" ON "erp"."urunler" USING btree ("firma_id","barkod") WHERE "erp"."urunler"."barkod" is not null and "erp"."urunler"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "urunler_firma_ad_idx" ON "erp"."urunler" USING btree ("firma_id","ad");--> statement-breakpoint
CREATE INDEX "urunler_kategori_idx" ON "erp"."urunler" USING btree ("kategori_id");--> statement-breakpoint
CREATE INDEX "cari_hareketler_firma_cari_tarih_idx" ON "erp"."cari_hareketler" USING btree ("firma_id","cari_id","tarih");--> statement-breakpoint
CREATE INDEX "cari_hareketler_vade_idx" ON "erp"."cari_hareketler" USING btree ("firma_id","vade_tarihi");--> statement-breakpoint
CREATE UNIQUE INDEX "cariler_firma_kod_uq" ON "erp"."cariler" USING btree ("firma_id","kod") WHERE "erp"."cariler"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "cariler_firma_unvan_idx" ON "erp"."cariler" USING btree ("firma_id","unvan");--> statement-breakpoint
CREATE INDEX "cariler_firma_vergi_idx" ON "erp"."cariler" USING btree ("firma_id","vergi_no");--> statement-breakpoint
CREATE INDEX "tahsilat_odemeler_firma_tarih_idx" ON "erp"."tahsilat_odemeler" USING btree ("firma_id","tarih");--> statement-breakpoint
CREATE INDEX "belge_satirlari_belge_idx" ON "erp"."belge_satirlari" USING btree ("belge_id");--> statement-breakpoint
CREATE INDEX "belge_satirlari_urun_idx" ON "erp"."belge_satirlari" USING btree ("firma_id","urun_id");--> statement-breakpoint
CREATE UNIQUE INDEX "belgeler_firma_no_uq" ON "erp"."belgeler" USING btree ("firma_id","tur","yon","belge_no");--> statement-breakpoint
CREATE INDEX "belgeler_firma_tarih_idx" ON "erp"."belgeler" USING btree ("firma_id","tur","yon","tarih");--> statement-breakpoint
CREATE INDEX "belgeler_cari_idx" ON "erp"."belgeler" USING btree ("firma_id","cari_id");--> statement-breakpoint
CREATE INDEX "belgeler_kaynak_idx" ON "erp"."belgeler" USING btree ("kaynak_belge_id");--> statement-breakpoint
CREATE INDEX "kasa_hareketleri_firma_hesap_tarih_idx" ON "erp"."kasa_hareketleri" USING btree ("firma_id","hesap_id","tarih");--> statement-breakpoint
CREATE INDEX "kasa_hesaplari_firma_idx" ON "erp"."kasa_hesaplari" USING btree ("firma_id");