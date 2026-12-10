CREATE TABLE erp.tanitim_alicilari (
  eposta text PRIMARY KEY CHECK(eposta=lower(eposta)),
  segment text NOT NULL CHECK(segment IN ('trendyol','pazaryeri','dropshipping')),
  izin_kaynagi text NOT NULL,
  izin_tarihi timestamptz NOT NULL,
  ekleyen text NOT NULL REFERENCES erp.kullanicilar(id),
  cikis_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  cikis_at timestamptz
);
--> statement-breakpoint
ALTER TABLE erp.tanitim_alicilari ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE UNIQUE INDEX tanitim_davet_bir_kez ON erp.eposta_kuyrugu (lower(alici)) WHERE sablon='dukian_tanitim_v1' AND firma_id IS NULL;
