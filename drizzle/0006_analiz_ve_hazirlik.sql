ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "komisyon_kurus" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "kargo_kurus" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "hizmet_kurus" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "hakedis_kurus" integer;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "hakedis_tarihi" date;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "kesinti_kaynagi" text DEFAULT 'tahmini' NOT NULL;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "hazirlik" text DEFAULT 'bekliyor' NOT NULL;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "paketlenme_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "kargo_firmasi" text;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "takip_no" text;--> statement-breakpoint
CREATE INDEX "eticaret_siparis_hazirlik_idx" ON "erp"."eticaret_siparisleri" USING btree ("firma_id","hazirlik");