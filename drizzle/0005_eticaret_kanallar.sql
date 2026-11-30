ALTER TABLE "erp"."eticaret_magazalari" ALTER COLUMN "anahtar_sifreli" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_magazalari" ALTER COLUMN "gizli_sifreli" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_magazalari" ADD COLUMN "kimlik_sifreli" text;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_magazalari" ADD COLUMN "ayarlar" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_urun_eslesmeleri" ADD COLUMN "uzak_ek" text;--> statement-breakpoint
CREATE UNIQUE INDEX "eticaret_magaza_platform_uq" ON "erp"."eticaret_magazalari" USING btree ("firma_id","platform") WHERE deleted_at is null;--> statement-breakpoint
INSERT INTO erp.eklentiler (kod, ad, aciklama, kategori, surum, varsayilan_acik, gerekli_paketler)
VALUES
  ('trendyol', 'Trendyol', 'Trendyol mağazanızı bağlar: ürünleri eşleştirir, stok ve fiyatı ERP''den gönderir, siparişleri müşterisiyle ERP''ye alır.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme']),
  ('hepsiburada', 'Hepsiburada', 'Hepsiburada mağazanızı bağlar: listelemeleri eşleştirir, stok ve fiyatı ERP''den gönderir, siparişleri ERP''ye alır.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme']),
  ('n11', 'N11', 'N11 mağazanızı bağlar: ürünleri eşleştirir, stok ve fiyatı ERP''den gönderir, siparişleri müşterisiyle ERP''ye alır.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme']),
  ('shopify', 'Shopify', 'Shopify mağazanızı bağlar: ürün ve varyasyonları eşleştirir, stok ve fiyatı ERP''den gönderir, siparişleri müşterisiyle ERP''ye alır.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme'])
ON CONFLICT (kod) DO NOTHING;
