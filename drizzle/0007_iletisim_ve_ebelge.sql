CREATE TABLE "erp"."e_belgeler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"belge_id" uuid NOT NULL,
	"tur" text NOT NULL,
	"saglayici" text DEFAULT 'nilvera' NOT NULL,
	"uuid" uuid NOT NULL,
	"belge_no" text,
	"durum" text NOT NULL,
	"hata" text,
	"alici_etiketi" text,
	"kullanici_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."entegrasyon_hesaplari" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"tur" text NOT NULL,
	"kimlik_sifreli" text NOT NULL,
	"ayarlar" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"son_hata" text,
	"son_hata_at" timestamp with time zone,
	"kullanici_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."mesajlar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"kanal" text NOT NULL,
	"alici" text NOT NULL,
	"metin" text NOT NULL,
	"kaynak" text DEFAULT 'manuel' NOT NULL,
	"cari_id" uuid,
	"durum" text DEFAULT 'beklemede' NOT NULL,
	"deneme_sayisi" integer DEFAULT 0 NOT NULL,
	"hata" text,
	"saglayici_id" text,
	"sonraki_deneme" timestamp with time zone DEFAULT now() NOT NULL,
	"gonderildi_at" timestamp with time zone,
	"kullanici_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erp"."odeme_linkleri" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firma_id" uuid NOT NULL,
	"cari_id" uuid NOT NULL,
	"tutar_kurus" integer NOT NULL,
	"aciklama" text,
	"anahtar_ozeti" text NOT NULL,
	"durum" text DEFAULT 'bekliyor' NOT NULL,
	"saglayici_token" text,
	"odeme_id" text,
	"tahsilat_id" uuid,
	"son_gecerlilik" timestamp with time zone NOT NULL,
	"odendi_at" timestamp with time zone,
	"kullanici_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "erp"."e_belgeler" ADD CONSTRAINT "e_belgeler_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."e_belgeler" ADD CONSTRAINT "e_belgeler_belge_id_belgeler_id_fk" FOREIGN KEY ("belge_id") REFERENCES "erp"."belgeler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."e_belgeler" ADD CONSTRAINT "e_belgeler_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."entegrasyon_hesaplari" ADD CONSTRAINT "entegrasyon_hesaplari_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."entegrasyon_hesaplari" ADD CONSTRAINT "entegrasyon_hesaplari_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."mesajlar" ADD CONSTRAINT "mesajlar_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."mesajlar" ADD CONSTRAINT "mesajlar_cari_id_cariler_id_fk" FOREIGN KEY ("cari_id") REFERENCES "erp"."cariler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."mesajlar" ADD CONSTRAINT "mesajlar_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."odeme_linkleri" ADD CONSTRAINT "odeme_linkleri_firma_id_firmalar_id_fk" FOREIGN KEY ("firma_id") REFERENCES "erp"."firmalar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."odeme_linkleri" ADD CONSTRAINT "odeme_linkleri_cari_id_cariler_id_fk" FOREIGN KEY ("cari_id") REFERENCES "erp"."cariler"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erp"."odeme_linkleri" ADD CONSTRAINT "odeme_linkleri_kullanici_id_kullanicilar_id_fk" FOREIGN KEY ("kullanici_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "e_belgeler_belge_uq" ON "erp"."e_belgeler" USING btree ("belge_id");--> statement-breakpoint
CREATE INDEX "e_belgeler_firma_idx" ON "erp"."e_belgeler" USING btree ("firma_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "entegrasyon_hesap_tur_uq" ON "erp"."entegrasyon_hesaplari" USING btree ("firma_id","tur");--> statement-breakpoint
CREATE INDEX "mesajlar_firma_idx" ON "erp"."mesajlar" USING btree ("firma_id","created_at");--> statement-breakpoint
CREATE INDEX "mesajlar_bekleyen_idx" ON "erp"."mesajlar" USING btree ("firma_id","sonraki_deneme") WHERE "erp"."mesajlar"."durum" = 'beklemede';--> statement-breakpoint
CREATE INDEX "mesajlar_cari_idx" ON "erp"."mesajlar" USING btree ("cari_id","kaynak","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "odeme_linkleri_anahtar_uq" ON "erp"."odeme_linkleri" USING btree ("anahtar_ozeti");--> statement-breakpoint
CREATE INDEX "odeme_linkleri_firma_idx" ON "erp"."odeme_linkleri" USING btree ("firma_id","created_at");--> statement-breakpoint
DO $$
DECLARE
  t text;
  tablolar text[] := ARRAY['entegrasyon_hesaplari','mesajlar','e_belgeler','odeme_linkleri'];
  sahip text := (SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'erp');
BEGIN
  FOREACH t IN ARRAY tablolar LOOP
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
GRANT SELECT, INSERT, UPDATE, DELETE ON erp.entegrasyon_hesaplari TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON erp.mesajlar, erp.e_belgeler, erp.odeme_linkleri TO erp_app;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['entegrasyon_hesaplari','e_belgeler','odeme_linkleri'] LOOP
    EXECUTE format('CREATE TRIGGER denetim AFTER INSERT OR UPDATE OR DELETE ON erp.%I FOR EACH ROW EXECUTE FUNCTION erp.denetim_tetikleyici()', t);
  END LOOP;
END $$;
--> statement-breakpoint
INSERT INTO erp.eklentiler (kod, ad, aciklama, kategori, surum, varsayilan_acik, gerekli_paketler)
VALUES
  ('sms', 'SMS (Netgsm)', 'Netgsm hesabınızla müşterilere SMS gönderir: tahsilat hatırlatma, kargo bildirimi ve elle mesaj.', 'iletisim', '1.0.0', false, NULL),
  ('whatsapp', 'WhatsApp Business', 'WhatsApp Business Platform (Cloud API) ile onaylı şablonlarla müşterilere WhatsApp mesajı gönderir.', 'iletisim', '1.0.0', false, NULL),
  ('efatura', 'e-Fatura / e-Arşiv (Nilvera)', 'Satış faturalarını Nilvera üzerinden GİB''e e-Fatura ya da e-Arşiv olarak iletir; alıcının e-Fatura mükellefi olup olmadığını kendisi bulur.', 'finans', '1.0.0', false, ARRAY['pro','isletme'])
ON CONFLICT (kod) DO NOTHING;
