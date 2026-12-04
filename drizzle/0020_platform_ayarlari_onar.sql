-- Eski bir kurulumda mağaza geçişlerinden önceki ayar tablosu atlanmış olabilir.
DO $$
DECLARE sahip name;
BEGIN
  IF to_regclass('erp.platform_ayarlari') IS NULL THEN
    CREATE TABLE erp.platform_ayarlari (
      anahtar text PRIMARY KEY,
      deger_sifreli text NOT NULL,
      guncelleyen_id text REFERENCES erp.kullanicilar(id) ON DELETE SET NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE erp.platform_ayarlari ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON erp.platform_ayarlari FROM erp_app;
    SELECT pg_get_userbyid(nspowner) INTO sahip FROM pg_namespace WHERE nspname = 'erp';
    EXECUTE format('ALTER TABLE erp.platform_ayarlari OWNER TO %I', sahip);
  END IF;
END $$;
