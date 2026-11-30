CREATE TABLE "erp"."ai_kullanim" (
	"firma_id" uuid NOT NULL,
	"gun" date NOT NULL,
	"istek" integer DEFAULT 0 NOT NULL,
	"girdi_token" integer DEFAULT 0 NOT NULL,
	"cikti_token" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "erp"."belgeler" ADD COLUMN "istemci_anahtari" text;--> statement-breakpoint
ALTER TABLE "erp"."ai_kullanim" ADD CONSTRAINT "ai_kullanim_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_kullanim_firma_gun_uq" ON "erp"."ai_kullanim" USING btree ("firma_id","gun");--> statement-breakpoint
CREATE UNIQUE INDEX "belgeler_istemci_anahtari_uq" ON "erp"."belgeler" USING btree ("firma_id","istemci_anahtari") WHERE "erp"."belgeler"."istemci_anahtari" is not null;--> statement-breakpoint
ALTER TABLE erp.ai_kullanim ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY kiraci_okuma ON erp.ai_kullanim FOR SELECT TO erp_app USING (firma_id = erp.aktif_firma_id());
--> statement-breakpoint
CREATE POLICY kiraci_ekleme ON erp.ai_kullanim FOR INSERT TO erp_app WITH CHECK (firma_id = erp.aktif_firma_id());
--> statement-breakpoint
CREATE POLICY kiraci_guncelleme ON erp.ai_kullanim FOR UPDATE TO erp_app USING (firma_id = erp.aktif_firma_id()) WITH CHECK (firma_id = erp.aktif_firma_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON erp.ai_kullanim TO erp_app;
--> statement-breakpoint
DO $$
DECLARE sahip text := (SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'erp');
BEGIN
  IF (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'erp.ai_kullanim'::regclass) <> sahip THEN
    EXECUTE format('ALTER TABLE erp.ai_kullanim OWNER TO %I', sahip);
  END IF;
END $$;
--> statement-breakpoint
INSERT INTO erp.eklentiler (kod, ad, aciklama, kategori, surum, varsayilan_acik, gerekli_paketler)
VALUES
  ('swipeup', 'SwipeUp Store', 'Ürünlerinizi SwipeUp uygulamasının Store bölümünde satın: ürünler ERP''den yayınlanır, stok ve fiyat ERP''den gider, siparişler ERP''ye gelir.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme']),
  ('asistan', 'Yapay Zekâ Asistanı', 'Türkçe soru sorun: satış, stok, cari, nakit ve kârlılık verinizden cevap verir. Fiş/fatura fotoğrafından taslak alış faturası hazırlar.', 'raporlama', '1.0.0', false, ARRAY['pro','isletme'])
ON CONFLICT (kod) DO NOTHING;
