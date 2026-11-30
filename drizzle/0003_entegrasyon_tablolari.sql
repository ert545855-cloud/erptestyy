CREATE TABLE "erp"."eticaret_magazalari" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"platform" text DEFAULT 'woocommerce' NOT NULL,
	"ad" text NOT NULL,
	"site_url" text NOT NULL,
	"anahtar_sifreli" text NOT NULL,
	"gizli_sifreli" text NOT NULL,
	"webhook_gizli_sifreli" text NOT NULL,
	"depo_id" uuid,
	"stok_gonder" boolean DEFAULT true NOT NULL,
	"fiyat_gonder" boolean DEFAULT false NOT NULL,
	"siparis_al" boolean DEFAULT true NOT NULL,
	"siparis_belge_turu" text DEFAULT 'siparis' NOT NULL,
	"kullanici_id" text,
	"aktif" boolean DEFAULT true NOT NULL,
	"son_siparis_senkron" timestamp with time zone,
	"son_stok_senkron" timestamp with time zone,
	"son_urun_aktarim" timestamp with time zone,
	"son_hata" text,
	"son_hata_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "erp"."eticaret_siparisleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"magaza_id" uuid NOT NULL,
	"uzak_id" text NOT NULL,
	"uzak_no" text,
	"uzak_durum" text,
	"musteri" text,
	"toplam_kurus" integer DEFAULT 0 NOT NULL,
	"tarih" timestamp with time zone,
	"belge_id" uuid,
	"cari_id" uuid,
	"durum" text DEFAULT 'aktarildi' NOT NULL,
	"not" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."eticaret_urun_eslesmeleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"magaza_id" uuid NOT NULL,
	"urun_id" uuid NOT NULL,
	"uzak_urun_id" text NOT NULL,
	"uzak_varyasyon_id" text DEFAULT '' NOT NULL,
	"uzak_sku" text,
	"son_gonderilen_stok" numeric(18, 3),
	"son_gonderilen_fiyat_kurus" integer,
	"son_senkron" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."izlenen_siteler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"ad" text NOT NULL,
	"url" text NOT NULL,
	"aranan_metin" text,
	"aktif" boolean DEFAULT true NOT NULL,
	"son_durum" text DEFAULT 'bilinmiyor' NOT NULL,
	"son_kod" integer,
	"son_sure_ms" integer,
	"son_hata" text,
	"son_kontrol" timestamp with time zone,
	"durum_degisim" timestamp with time zone,
	"ssl_bitis" timestamp with time zone,
	"ssl_uyari_gonderildi" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "erp"."site_kontrolleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"zaman" timestamp with time zone DEFAULT now() NOT NULL,
	"basarili" boolean NOT NULL,
	"kod" integer,
	"sure_ms" integer,
	"hata" text
);
--> statement-breakpoint
ALTER TABLE "erp"."eticaret_magazalari" ADD CONSTRAINT "eticaret_magazalari_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_magazalari" ADD CONSTRAINT "eticaret_magazalari_depo_id_depolar_id_fk" FOREIGN KEY ("depo_id") REFERENCES "erp"."depolar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_magazalari" ADD CONSTRAINT "eticaret_magazalari_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD CONSTRAINT "eticaret_siparisleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD CONSTRAINT "eticaret_siparisleri_magaza_id_eticaret_magazalari_id_fk" FOREIGN KEY ("magaza_id") REFERENCES "erp"."eticaret_magazalari"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD CONSTRAINT "eticaret_siparisleri_belge_id_belgeler_id_fk" FOREIGN KEY ("belge_id") REFERENCES "erp"."belgeler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD CONSTRAINT "eticaret_siparisleri_cari_id_cariler_id_fk" FOREIGN KEY ("cari_id") REFERENCES "erp"."cariler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_urun_eslesmeleri" ADD CONSTRAINT "eticaret_urun_eslesmeleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_urun_eslesmeleri" ADD CONSTRAINT "eticaret_urun_eslesmeleri_magaza_id_eticaret_magazalari_id_fk" FOREIGN KEY ("magaza_id") REFERENCES "erp"."eticaret_magazalari"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_urun_eslesmeleri" ADD CONSTRAINT "eticaret_urun_eslesmeleri_urun_id_urunler_id_fk" FOREIGN KEY ("urun_id") REFERENCES "erp"."urunler"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."izlenen_siteler" ADD CONSTRAINT "izlenen_siteler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."site_kontrolleri" ADD CONSTRAINT "site_kontrolleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."site_kontrolleri" ADD CONSTRAINT "site_kontrolleri_site_id_izlenen_siteler_id_fk" FOREIGN KEY ("site_id") REFERENCES "erp"."izlenen_siteler"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "eticaret_magazalari_firma_idx" ON "erp"."eticaret_magazalari" USING btree ("firma_id");--> statement-breakpoint
CREATE UNIQUE INDEX "eticaret_siparis_uzak_uq" ON "erp"."eticaret_siparisleri" USING btree ("magaza_id","uzak_id");--> statement-breakpoint
CREATE INDEX "eticaret_siparis_firma_idx" ON "erp"."eticaret_siparisleri" USING btree ("firma_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "eticaret_eslesme_uzak_uq" ON "erp"."eticaret_urun_eslesmeleri" USING btree ("magaza_id","uzak_urun_id","uzak_varyasyon_id");--> statement-breakpoint
CREATE UNIQUE INDEX "eticaret_eslesme_urun_uq" ON "erp"."eticaret_urun_eslesmeleri" USING btree ("magaza_id","urun_id");--> statement-breakpoint
CREATE INDEX "izlenen_siteler_firma_idx" ON "erp"."izlenen_siteler" USING btree ("firma_id");--> statement-breakpoint
CREATE INDEX "site_kontrolleri_site_zaman_idx" ON "erp"."site_kontrolleri" USING btree ("firma_id","site_id","zaman");