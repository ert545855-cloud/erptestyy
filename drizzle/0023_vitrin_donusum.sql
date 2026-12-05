CREATE TABLE erp.vitrin_donusum (
 id uuid PRIMARY KEY,
 olusturma timestamptz NOT NULL DEFAULT now(),
 firma_id uuid UNIQUE REFERENCES erp.firmalar ON DELETE CASCADE,
 ilk_paylasim timestamptz
);
--> statement-breakpoint
ALTER TABLE erp.vitrin_donusum ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY firma_okur ON erp.vitrin_donusum FOR SELECT TO erp_app USING (firma_id=erp.aktif_firma_id());
--> statement-breakpoint
CREATE POLICY firma_paylasir ON erp.vitrin_donusum FOR UPDATE TO erp_app USING (firma_id=erp.aktif_firma_id() AND erp.firma_yazilabilir()) WITH CHECK (firma_id=erp.aktif_firma_id());
--> statement-breakpoint
GRANT SELECT, UPDATE (ilk_paylasim) ON erp.vitrin_donusum TO erp_app;
