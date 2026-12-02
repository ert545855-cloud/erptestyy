ALTER TYPE "erp"."abonelik_durumu" ADD VALUE 'odeme_bekliyor' BEFORE 'deneme';--> statement-breakpoint
CREATE TABLE "erp"."ariza_hareketleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"ariza_id" uuid NOT NULL,
	"kullanici_id" text,
	"tip" text NOT NULL,
	"metin" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."ariza_kategorileri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"ad" text NOT NULL,
	"sira" integer DEFAULT 0 NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."arizalar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"no" text NOT NULL,
	"tur" text DEFAULT 'ariza' NOT NULL,
	"baslik" text NOT NULL,
	"aciklama" text,
	"kategori_id" uuid,
	"konum_id" uuid,
	"ekipman_id" uuid,
	"cari_id" uuid,
	"bildiren" text,
	"oncelik" text DEFAULT 'normal' NOT NULL,
	"durum" text DEFAULT 'acik' NOT NULL,
	"atanan_kullanici_id" text,
	"sla_hedef_at" timestamp with time zone,
	"sla_uyari_at" timestamp with time zone,
	"mudahale_at" timestamp with time zone,
	"cozuldu_at" timestamp with time zone,
	"kapandi_at" timestamp with time zone,
	"cozum_notu" text,
	"maliyet_kurus" integer DEFAULT 0 NOT NULL,
	"fatura_belge_id" uuid,
	"bakim_plan_id" uuid,
	"planlanan_tarih" timestamp with time zone,
	"kontrol_listesi" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"olusturan_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "erp"."bakim_planlari" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"ad" text NOT NULL,
	"aciklama" text,
	"ekipman_id" uuid,
	"konum_id" uuid,
	"kategori_id" uuid,
	"periyot_birim" text NOT NULL,
	"periyot_aralik" integer DEFAULT 1 NOT NULL,
	"sonraki_tarih" timestamp with time zone NOT NULL,
	"once_gun" integer DEFAULT 0 NOT NULL,
	"atanan_kullanici_id" text,
	"oncelik" text DEFAULT 'normal' NOT NULL,
	"kontrol_listesi" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"son_uretim_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."ekipmanlar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"ad" text NOT NULL,
	"kod" text,
	"konum_id" uuid,
	"kategori_id" uuid,
	"marka" text,
	"model" text,
	"seri_no" text,
	"notlar" text,
	"aktif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."konumlar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"ad" text NOT NULL,
	"kat" text,
	"tur" text DEFAULT 'ortak_alan' NOT NULL,
	"cari_id" uuid,
	"aktif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "erp"."firma_ayarlari" ADD COLUMN "moduller" text[];--> statement-breakpoint
ALTER TABLE "erp"."firma_ayarlari" ADD COLUMN "kurulum_tamam_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "erp"."firma_ayarlari" ADD COLUMN "ariza_ayarlari" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "erp"."ariza_hareketleri" ADD CONSTRAINT "ariza_hareketleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."ariza_hareketleri" ADD CONSTRAINT "ariza_hareketleri_ariza_id_arizalar_id_fk" FOREIGN KEY ("ariza_id") REFERENCES "erp"."arizalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."ariza_hareketleri" ADD CONSTRAINT "ariza_hareketleri_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."ariza_kategorileri" ADD CONSTRAINT "ariza_kategorileri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."arizalar" ADD CONSTRAINT "arizalar_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."arizalar" ADD CONSTRAINT "arizalar_kategori_id_ariza_kategorileri_id_fk" FOREIGN KEY ("kategori_id") REFERENCES "erp"."ariza_kategorileri"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."arizalar" ADD CONSTRAINT "arizalar_konum_id_konumlar_id_fk" FOREIGN KEY ("konum_id") REFERENCES "erp"."konumlar"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."arizalar" ADD CONSTRAINT "arizalar_ekipman_id_ekipmanlar_id_fk" FOREIGN KEY ("ekipman_id") REFERENCES "erp"."ekipmanlar"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."arizalar" ADD CONSTRAINT "arizalar_cari_id_cariler_id_fk" FOREIGN KEY ("cari_id") REFERENCES "erp"."cariler"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."arizalar" ADD CONSTRAINT "arizalar_atanan_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("atanan_kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."arizalar" ADD CONSTRAINT "arizalar_fatura_belge_id_belgeler_id_fk" FOREIGN KEY ("fatura_belge_id") REFERENCES "erp"."belgeler"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."arizalar" ADD CONSTRAINT "arizalar_bakim_plan_id_bakim_planlari_id_fk" FOREIGN KEY ("bakim_plan_id") REFERENCES "erp"."bakim_planlari"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."arizalar" ADD CONSTRAINT "arizalar_olusturan_id_kullanicilar_id_fk" FOREIGN KEY ("olusturan_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."bakim_planlari" ADD CONSTRAINT "bakim_planlari_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."bakim_planlari" ADD CONSTRAINT "bakim_planlari_ekipman_id_ekipmanlar_id_fk" FOREIGN KEY ("ekipman_id") REFERENCES "erp"."ekipmanlar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."bakim_planlari" ADD CONSTRAINT "bakim_planlari_konum_id_konumlar_id_fk" FOREIGN KEY ("konum_id") REFERENCES "erp"."konumlar"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."bakim_planlari" ADD CONSTRAINT "bakim_planlari_kategori_id_ariza_kategorileri_id_fk" FOREIGN KEY ("kategori_id") REFERENCES "erp"."ariza_kategorileri"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."bakim_planlari" ADD CONSTRAINT "bakim_planlari_atanan_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("atanan_kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."ekipmanlar" ADD CONSTRAINT "ekipmanlar_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."ekipmanlar" ADD CONSTRAINT "ekipmanlar_konum_id_konumlar_id_fk" FOREIGN KEY ("konum_id") REFERENCES "erp"."konumlar"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."ekipmanlar" ADD CONSTRAINT "ekipmanlar_kategori_id_ariza_kategorileri_id_fk" FOREIGN KEY ("kategori_id") REFERENCES "erp"."ariza_kategorileri"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."konumlar" ADD CONSTRAINT "konumlar_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."konumlar" ADD CONSTRAINT "konumlar_cari_id_cariler_id_fk" FOREIGN KEY ("cari_id") REFERENCES "erp"."cariler"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ariza_hareketleri_ariza_idx" ON "erp"."ariza_hareketleri" USING btree ("ariza_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ariza_kategorileri_ad_uq" ON "erp"."ariza_kategorileri" USING btree ("firma_id",lower("ad"));--> statement-breakpoint
CREATE UNIQUE INDEX "arizalar_no_uq" ON "erp"."arizalar" USING btree ("firma_id","no");--> statement-breakpoint
CREATE INDEX "arizalar_durum_idx" ON "erp"."arizalar" USING btree ("firma_id","durum");--> statement-breakpoint
CREATE INDEX "arizalar_atanan_idx" ON "erp"."arizalar" USING btree ("firma_id","atanan_kullanici_id");--> statement-breakpoint
CREATE INDEX "arizalar_sla_idx" ON "erp"."arizalar" USING btree ("sla_hedef_at") WHERE "erp"."arizalar"."durum" IN ('acik','atandi','islemde','beklemede') AND "erp"."arizalar"."sla_uyari_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "arizalar_bakim_uq" ON "erp"."arizalar" USING btree ("bakim_plan_id","planlanan_tarih");--> statement-breakpoint
CREATE INDEX "bakim_planlari_vade_idx" ON "erp"."bakim_planlari" USING btree ("sonraki_tarih") WHERE "erp"."bakim_planlari"."aktif";--> statement-breakpoint
CREATE INDEX "ekipmanlar_konum_idx" ON "erp"."ekipmanlar" USING btree ("firma_id","konum_id");--> statement-breakpoint
CREATE UNIQUE INDEX "konumlar_ad_uq" ON "erp"."konumlar" USING btree ("firma_id",lower("ad"));--> statement-breakpoint
CREATE INDEX "konumlar_cari_idx" ON "erp"."konumlar" USING btree ("firma_id","cari_id");--> statement-breakpoint
DO $$
DECLARE
  t text;
  sahip text := (SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'erp');
BEGIN
  FOREACH t IN ARRAY ARRAY['ariza_kategorileri','konumlar','ekipmanlar','bakim_planlari','arizalar','ariza_hareketleri'] LOOP
    EXECUTE format('ALTER TABLE erp.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY kiraci_okuma ON erp.%I FOR SELECT TO erp_app USING (firma_id = erp.aktif_firma_id())', t);
    EXECUTE format('CREATE POLICY kiraci_ekleme ON erp.%I FOR INSERT TO erp_app WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
    EXECUTE format('CREATE POLICY kiraci_guncelleme ON erp.%I FOR UPDATE TO erp_app USING (firma_id = erp.aktif_firma_id()) WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
    EXECUTE format('CREATE POLICY kiraci_silme ON erp.%I FOR DELETE TO erp_app USING (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON erp.%I TO erp_app', t);
    EXECUTE format('CREATE TRIGGER denetim AFTER INSERT OR UPDATE OR DELETE ON erp.%I FOR EACH ROW EXECUTE FUNCTION erp.denetim_tetikleyici()', t);
    IF (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = format('erp.%I', t)::regclass) <> sahip THEN
      EXECUTE format('ALTER TABLE erp.%I OWNER TO %I', t, sahip);
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint
-- Mevcut firmalar kurulumu tamamlamış sayılır (tüm modüller açık kalır)
UPDATE erp.firma_ayarlari SET kurulum_tamam_at = now() WHERE kurulum_tamam_at IS NULL;
--> statement-breakpoint
-- Arıza modülü tüm paketlerde seçilebilir
UPDATE erp.paketler SET moduller = array_append(moduller, 'ariza') WHERE NOT ('ariza' = ANY (moduller));
--> statement-breakpoint
-- Mevcut sahip ve yönetici rollerine arıza izinleri
INSERT INTO erp.rol_izinleri (firma_id, rol_id, modul, eylem)
SELECT r.firma_id, r.id, 'ariza', e
  FROM erp.roller r
 CROSS JOIN unnest(ARRAY['goruntule','olustur','duzenle','sil','disa_aktar']) AS e
 WHERE r.kod IN ('sahip','yonetici')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Her firmaya Teknisyen rolü
INSERT INTO erp.roller (firma_id, kod, ad, aciklama, sistem_rolu)
SELECT f.id, 'teknisyen', 'Teknisyen', 'Arıza ve bakım iş emirlerini görür, üzerine alır ve kapatır', true
  FROM erp.firmalar f
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO erp.rol_izinleri (firma_id, rol_id, modul, eylem)
SELECT r.firma_id, r.id, m, e
  FROM erp.roller r
 CROSS JOIN (VALUES ('ariza','goruntule'),('ariza','olustur'),('ariza','duzenle'),('cari','goruntule')) AS v(m, e)
 WHERE r.kod = 'teknisyen'
ON CONFLICT DO NOTHING;
