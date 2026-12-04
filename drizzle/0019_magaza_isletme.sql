ALTER TABLE erp.magaza_siparisleri ADD COLUMN kargo_kurus integer CHECK(kargo_kurus >= 0), ADD COLUMN komisyon_kurus integer CHECK(komisyon_kurus >= 0);
--> statement-breakpoint
ALTER TABLE erp.magaza_kalemleri ADD COLUMN maliyet_kurus bigint CHECK(maliyet_kurus >= 0), ADD COLUMN net_kurus integer, ADD COLUMN brut_kurus integer;
--> statement-breakpoint
ALTER TABLE erp.magazalar ADD COLUMN tasarim jsonb NOT NULL DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE erp.magaza_urunleri ADD COLUMN kaynak text, ADD COLUMN kaynak_stok integer, ADD COLUMN kaynak_maliyet integer, ADD COLUMN onceki_stok integer, ADD COLUMN onceki_maliyet integer, ADD COLUMN kaynak_tarih timestamptz, ADD COLUMN hedef smallint NOT NULL DEFAULT 20 CHECK(hedef BETWEEN 0 AND 99);
--> statement-breakpoint
CREATE TABLE erp.magaza_kaynaklari (
 firma_id uuid NOT NULL REFERENCES erp.firmalar ON DELETE CASCADE, ad text NOT NULL, esleme jsonb NOT NULL,
 PRIMARY KEY(firma_id,ad)
);
--> statement-breakpoint
CREATE TABLE erp.magaza_iadeleri (
 firma_id uuid NOT NULL REFERENCES erp.firmalar ON DELETE CASCADE, belge_id uuid NOT NULL, urun_id uuid NOT NULL,
 miktar integer NOT NULL CHECK(miktar>0), tur text NOT NULL CHECK(tur IN ('iade','degisim')), neden text NOT NULL,
 durum text NOT NULL DEFAULT 'talep', geri_kurus integer NOT NULL DEFAULT 0 CHECK(geri_kurus>=0),
 stok_iade boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(belge_id,urun_id), FOREIGN KEY(belge_id,urun_id) REFERENCES erp.magaza_kalemleri(belge_id,urun_id)
);
--> statement-breakpoint
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['magaza_kaynaklari','magaza_iadeleri'] LOOP
  EXECUTE format('ALTER TABLE erp.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY okuma ON erp.%I FOR SELECT TO erp_app USING (firma_id=erp.aktif_firma_id())',t);
  EXECUTE format('CREATE POLICY ekleme ON erp.%I FOR INSERT TO erp_app WITH CHECK (firma_id=erp.aktif_firma_id() AND erp.firma_yazilabilir())',t);
  EXECUTE format('CREATE POLICY guncelleme ON erp.%I FOR UPDATE TO erp_app USING (firma_id=erp.aktif_firma_id() AND erp.firma_yazilabilir()) WITH CHECK(firma_id=erp.aktif_firma_id() AND erp.firma_yazilabilir())',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE ON erp.%I TO erp_app',t);
 END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE erp.magaza_urunleri ADD COLUMN kaynak_kalan integer CHECK(kaynak_kalan>=0);
