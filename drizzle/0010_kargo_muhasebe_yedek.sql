CREATE TABLE "erp"."dis_aktarimlar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"hedef" text NOT NULL,
	"belge_id" uuid NOT NULL,
	"durum" text DEFAULT 'beklemede' NOT NULL,
	"uzak_id" text,
	"hata" text,
	"deneme_sayisi" integer DEFAULT 0 NOT NULL,
	"sonraki_deneme" timestamp with time zone DEFAULT now() NOT NULL,
	"aktarildi_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."yedekler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"hedef" text NOT NULL,
	"dosya_adi" text NOT NULL,
	"uzak_id" text,
	"boyut" integer,
	"durum" text NOT NULL,
	"hata" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "teslimat" jsonb;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "kargo_gonderi_id" text;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "kargo_etiket_url" text;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "kargo_takip_url" text;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "kargo_durum" text;--> statement-breakpoint
ALTER TABLE "erp"."eticaret_siparisleri" ADD COLUMN "kargo_ucret_kurus" integer;--> statement-breakpoint
ALTER TABLE "erp"."dis_aktarimlar" ADD CONSTRAINT "dis_aktarimlar_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."dis_aktarimlar" ADD CONSTRAINT "dis_aktarimlar_belge_id_belgeler_id_fk" FOREIGN KEY ("belge_id") REFERENCES "erp"."belgeler"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."yedekler" ADD CONSTRAINT "yedekler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dis_aktarimlar_belge_uq" ON "erp"."dis_aktarimlar" USING btree ("hedef","belge_id");--> statement-breakpoint
CREATE INDEX "dis_aktarimlar_bekleyen_idx" ON "erp"."dis_aktarimlar" USING btree ("firma_id","sonraki_deneme") WHERE "erp"."dis_aktarimlar"."durum" = 'beklemede';--> statement-breakpoint
CREATE INDEX "yedekler_firma_idx" ON "erp"."yedekler" USING btree ("firma_id","created_at");--> statement-breakpoint
DO $$
DECLARE
  t text;
  sahip text := (SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'erp');
BEGIN
  FOREACH t IN ARRAY ARRAY['dis_aktarimlar','yedekler'] LOOP
    EXECUTE format('ALTER TABLE erp.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY kiraci_okuma ON erp.%I FOR SELECT TO erp_app USING (firma_id = erp.aktif_firma_id())', t);
    EXECUTE format('CREATE POLICY kiraci_ekleme ON erp.%I FOR INSERT TO erp_app WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
    EXECUTE format('CREATE POLICY kiraci_guncelleme ON erp.%I FOR UPDATE TO erp_app USING (firma_id = erp.aktif_firma_id()) WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
    EXECUTE format('CREATE POLICY kiraci_silme ON erp.%I FOR DELETE TO erp_app USING (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
    IF (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = format('erp.%I', t)::regclass) <> sahip THEN
      EXECUTE format('ALTER TABLE erp.%I OWNER TO %I', t, sahip);
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON erp.dis_aktarimlar TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON erp.yedekler TO erp_app;
--> statement-breakpoint
INSERT INTO erp.eklentiler (kod, ad, aciklama, kategori, surum, varsayilan_acik, gerekli_paketler)
VALUES
  ('kargo', 'Kargo Entegrasyonu (Geliver)', 'Yurtiçi, Aras, MNG, PTT, Sürat ve diğer kargo firmalarından tek tıkla etiket: fiyatlar karşılaştırılır, takip numarası siparişe yazılır, kargo teslim alınca müşteri bilgilendirilir.', 'entegrasyon', '1.0.0', false, NULL),
  ('parasut', 'Paraşüt Muhasebe', 'Onaylanan satış ve alış faturalarını cari ve ürünleriyle birlikte Paraşüt hesabınıza otomatik aktarır; mali müşaviriniz Paraşüt''ten çalışmaya devam eder.', 'finans', '1.0.0', false, ARRAY['pro','isletme']),
  ('ticimax', 'Ticimax', 'Ticimax e-ticaret sitenizin ürünleri, stok ve fiyatı ile ödenmiş siparişleri.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme']),
  ('ideasoft', 'İdeasoft', 'İdeasoft e-ticaret sitenizin ürünleri, stok ve fiyatı ile ödenmiş siparişleri.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme']),
  ('drive_yedek', 'Google Drive Yedeği', 'Her gece tüm verilerinizin Excel yedeğini kendi Google Drive hesabınıza koyar; son 30 yedek saklanır.', 'diger', '1.0.0', false, NULL)
ON CONFLICT (kod) DO NOTHING;
