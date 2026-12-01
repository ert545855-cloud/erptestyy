CREATE TABLE "erp"."pazaryeri_listeleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"magaza_id" uuid NOT NULL,
	"urun_id" uuid NOT NULL,
	"kategori_id" text NOT NULL,
	"kategori_adi" text,
	"marka_id" text,
	"marka_adi" text,
	"baslik" text NOT NULL,
	"aciklama" text NOT NULL,
	"ozellikler" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ek" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"durum" text DEFAULT 'taslak' NOT NULL,
	"takip_id" text,
	"hata" text,
	"gonderildi_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "erp"."pazaryeri_listeleri" ADD CONSTRAINT "pazaryeri_listeleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."pazaryeri_listeleri" ADD CONSTRAINT "pazaryeri_listeleri_magaza_id_eticaret_magazalari_id_fk" FOREIGN KEY ("magaza_id") REFERENCES "erp"."eticaret_magazalari"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."pazaryeri_listeleri" ADD CONSTRAINT "pazaryeri_listeleri_urun_id_urunler_id_fk" FOREIGN KEY ("urun_id") REFERENCES "erp"."urunler"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pazaryeri_listeleri_uq" ON "erp"."pazaryeri_listeleri" USING btree ("magaza_id","urun_id");--> statement-breakpoint
CREATE INDEX "pazaryeri_listeleri_bekleyen_idx" ON "erp"."pazaryeri_listeleri" USING btree ("magaza_id") WHERE "erp"."pazaryeri_listeleri"."durum" = 'gonderildi';--> statement-breakpoint
DO $$
DECLARE
  sahip text := (SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'erp');
BEGIN
  ALTER TABLE erp.pazaryeri_listeleri ENABLE ROW LEVEL SECURITY;
  CREATE POLICY kiraci_okuma ON erp.pazaryeri_listeleri FOR SELECT TO erp_app USING (firma_id = erp.aktif_firma_id());
  CREATE POLICY kiraci_ekleme ON erp.pazaryeri_listeleri FOR INSERT TO erp_app WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir());
  CREATE POLICY kiraci_guncelleme ON erp.pazaryeri_listeleri FOR UPDATE TO erp_app USING (firma_id = erp.aktif_firma_id()) WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir());
  CREATE POLICY kiraci_silme ON erp.pazaryeri_listeleri FOR DELETE TO erp_app USING (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir());
  IF (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'erp.pazaryeri_listeleri'::regclass) <> sahip THEN
    EXECUTE format('ALTER TABLE erp.pazaryeri_listeleri OWNER TO %I', sahip);
  END IF;
END $$;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON erp.pazaryeri_listeleri TO erp_app;
--> statement-breakpoint
CREATE TRIGGER denetim AFTER INSERT OR UPDATE OR DELETE ON erp.pazaryeri_listeleri FOR EACH ROW EXECUTE FUNCTION erp.denetim_tetikleyici();
