CREATE TABLE erp.magaza_alanlari (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firma_id uuid NOT NULL REFERENCES erp.firmalar(id) ON DELETE CASCADE,
  alan text NOT NULL,
  kod text NOT NULL DEFAULT (gen_random_uuid()::text),
  dogrulandi boolean NOT NULL DEFAULT false,
  islem_no text,
  UNIQUE (firma_id, alan)
);
--> statement-breakpoint
CREATE UNIQUE INDEX magaza_alanlari_aktif_uq ON erp.magaza_alanlari (alan) WHERE dogrulandi;
--> statement-breakpoint
ALTER TABLE erp.magaza_alanlari ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY firma_okur ON erp.magaza_alanlari FOR SELECT TO erp_app USING (firma_id = erp.aktif_firma_id());
--> statement-breakpoint
CREATE POLICY firma_yazar ON erp.magaza_alanlari FOR ALL TO erp_app
  USING (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())
  WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON erp.magaza_alanlari TO erp_app;
