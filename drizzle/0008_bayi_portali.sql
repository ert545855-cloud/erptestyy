CREATE TABLE "erp"."bayiler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"cari_id" uuid NOT NULL,
	"iskonto_x100" integer DEFAULT 0 NOT NULL,
	"min_siparis_kurus" integer DEFAULT 0 NOT NULL,
	"stok_gizle" boolean DEFAULT true NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"anahtar_surum" integer DEFAULT 1 NOT NULL,
	"anahtar_ozeti" text NOT NULL,
	"son_giris" timestamp with time zone,
	"kullanici_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "erp"."bayiler" ADD CONSTRAINT "bayiler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."bayiler" ADD CONSTRAINT "bayiler_cari_id_cariler_id_fk" FOREIGN KEY ("cari_id") REFERENCES "erp"."cariler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."bayiler" ADD CONSTRAINT "bayiler_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bayiler_cari_uq" ON "erp"."bayiler" USING btree ("firma_id","cari_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bayiler_anahtar_uq" ON "erp"."bayiler" USING btree ("anahtar_ozeti");--> statement-breakpoint
ALTER TABLE erp.bayiler ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY kiraci_okuma ON erp.bayiler FOR SELECT TO erp_app USING (firma_id = erp.aktif_firma_id());
--> statement-breakpoint
CREATE POLICY kiraci_ekleme ON erp.bayiler FOR INSERT TO erp_app WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir());
--> statement-breakpoint
CREATE POLICY kiraci_guncelleme ON erp.bayiler FOR UPDATE TO erp_app USING (firma_id = erp.aktif_firma_id()) WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir());
--> statement-breakpoint
CREATE POLICY kiraci_silme ON erp.bayiler FOR DELETE TO erp_app USING (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON erp.bayiler TO erp_app;
--> statement-breakpoint
CREATE TRIGGER denetim AFTER INSERT OR UPDATE OR DELETE ON erp.bayiler FOR EACH ROW EXECUTE FUNCTION erp.denetim_tetikleyici();
--> statement-breakpoint
DO $$
DECLARE sahip text := (SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'erp');
BEGIN
  IF (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'erp.bayiler'::regclass) <> sahip THEN
    EXECUTE format('ALTER TABLE erp.bayiler OWNER TO %I', sahip);
  END IF;
END $$;
