CREATE TABLE erp.magazalar (
 firma_id uuid PRIMARY KEY REFERENCES erp.firmalar ON DELETE CASCADE,
 ad text NOT NULL, aciklama text NOT NULL DEFAULT '', yayinda boolean NOT NULL DEFAULT false,
 renk text NOT NULL DEFAULT '#2454d5'
);
--> statement-breakpoint
CREATE TABLE erp.magaza_urunleri (
 firma_id uuid NOT NULL REFERENCES erp.firmalar ON DELETE CASCADE,
 urun_id uuid NOT NULL REFERENCES erp.urunler ON DELETE CASCADE,
 yayinda boolean NOT NULL DEFAULT false,
 miktar integer NOT NULL DEFAULT 0 CHECK (miktar >= 0),
 tedarik_ref text, tedarik_stok integer NOT NULL DEFAULT 0 CHECK (tedarik_stok >= 0),
 PRIMARY KEY (firma_id,urun_id)
);
--> statement-breakpoint
CREATE TABLE erp.magaza_siparisleri (
 firma_id uuid NOT NULL REFERENCES erp.firmalar ON DELETE CASCADE,
 belge_id uuid PRIMARY KEY REFERENCES erp.belgeler ON DELETE CASCADE,
 anahtar uuid NOT NULL, istemci_izi text NOT NULL, ad text NOT NULL, email text NOT NULL, adres text NOT NULL,
 telefon text NOT NULL, il text NOT NULL, ilce text NOT NULL, posta_kodu text NOT NULL, ulke text NOT NULL,
 odeme_yontemi text NOT NULL CHECK (odeme_yontemi IN ('kapida','kart')),
 odeme_linki_id uuid REFERENCES erp.odeme_linkleri, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (firma_id,anahtar)
);
--> statement-breakpoint
CREATE TABLE erp.magaza_kalemleri (
 firma_id uuid NOT NULL REFERENCES erp.firmalar ON DELETE CASCADE,
 belge_id uuid NOT NULL REFERENCES erp.magaza_siparisleri ON DELETE CASCADE,
 urun_id uuid NOT NULL REFERENCES erp.urunler,
 miktar integer NOT NULL CHECK (miktar > 0), tedarik_ref text,
 PRIMARY KEY (belge_id,urun_id)
);
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['magazalar','magaza_urunleri','magaza_siparisleri','magaza_kalemleri'] LOOP
  EXECUTE format('ALTER TABLE erp.%I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('CREATE POLICY okuma ON erp.%I FOR SELECT TO erp_app USING (firma_id = erp.aktif_firma_id())', t);
  EXECUTE format('CREATE POLICY yazma ON erp.%I FOR INSERT TO erp_app WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
  EXECUTE format('CREATE POLICY guncelleme ON erp.%I FOR UPDATE TO erp_app USING (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir()) WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE ON erp.%I TO erp_app', t);
 END LOOP;
END $$;
