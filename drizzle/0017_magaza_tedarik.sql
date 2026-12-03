CREATE TABLE erp.cj_baglantilari (
 firma_id uuid PRIMARY KEY REFERENCES erp.firmalar(id) ON DELETE CASCADE,
 hesap text NOT NULL, token text NOT NULL, son_gecerlilik timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE erp.cj_gonderileri (
 firma_id uuid NOT NULL REFERENCES erp.firmalar(id) ON DELETE CASCADE,
 belge_id uuid NOT NULL REFERENCES erp.belgeler(id),
 son_deneme timestamptz NOT NULL DEFAULT now(), hesap text NOT NULL, cj_id text, durum text NOT NULL, takip text,
 PRIMARY KEY (firma_id, belge_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX magaza_cj_varyant_uq ON erp.magaza_urunleri(firma_id,tedarik_ref) WHERE tedarik_ref IS NOT NULL;
--> statement-breakpoint
DO $$
DECLARE tablo text;
BEGIN
 FOREACH tablo IN ARRAY ARRAY['cj_baglantilari','cj_gonderileri'] LOOP
  EXECUTE format('ALTER TABLE erp.%I ENABLE ROW LEVEL SECURITY', tablo);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE ON erp.%I TO erp_app', tablo);
  EXECUTE format('CREATE POLICY oku ON erp.%I FOR SELECT TO erp_app USING (firma_id=erp.aktif_firma_id())', tablo);
  EXECUTE format('CREATE POLICY ekle ON erp.%I FOR INSERT TO erp_app WITH CHECK (firma_id=erp.aktif_firma_id() AND erp.firma_yazilabilir())', tablo);
  EXECUTE format('CREATE POLICY duzenle ON erp.%I FOR UPDATE TO erp_app USING (firma_id=erp.aktif_firma_id()) WITH CHECK (firma_id=erp.aktif_firma_id() AND erp.firma_yazilabilir())', tablo);
 END LOOP;
END $$;
