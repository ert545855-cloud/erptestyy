ALTER TABLE erp.tanitim_alicilari ADD COLUMN davet_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  ADD COLUMN kullanildi_at timestamptz;
--> statement-breakpoint
CREATE TABLE erp.tanitim_adaylari (
  eposta text PRIMARY KEY CHECK (eposta=lower(eposta)),
  marka text NOT NULL,
  kaynak text NOT NULL,
  magaza text NOT NULL,
  kontrol_tarihi date NOT NULL
);
--> statement-breakpoint
ALTER TABLE erp.tanitim_adaylari ENABLE ROW LEVEL SECURITY;
