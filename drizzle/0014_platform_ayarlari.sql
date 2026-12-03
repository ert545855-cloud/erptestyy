CREATE TABLE "erp"."platform_ayarlari" (
	"anahtar" text PRIMARY KEY NOT NULL,
	"deger_sifreli" text NOT NULL,
	"guncelleyen_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "erp"."platform_ayarlari" ADD CONSTRAINT "platform_ayarlari_guncelleyen_id_kullanicilar_id_fk" FOREIGN KEY ("guncelleyen_id") REFERENCES "erp"."kullanicilar"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Yalnız süper admin (sistemIslemi, şema sahibi) okur/yazar: erp_app'e yetki yok, RLS açık ve politika yok
ALTER TABLE "erp"."platform_ayarlari" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON erp.platform_ayarlari FROM erp_app;
--> statement-breakpoint
DO $$
DECLARE sahip text := (SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'erp');
BEGIN
  IF (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'erp.platform_ayarlari'::regclass) <> sahip THEN
    EXECUTE format('ALTER TABLE erp.platform_ayarlari OWNER TO %I', sahip);
  END IF;
END $$;
