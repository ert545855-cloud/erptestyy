-- Entegrasyon eklentileri (site izleme, WooCommerce): RLS, yetkiler, denetim ve eklenti kayıtları
DO $$
DECLARE
  t text;
  tablolar text[] := ARRAY['izlenen_siteler','site_kontrolleri','eticaret_magazalari','eticaret_urun_eslesmeleri','eticaret_siparisleri'];
BEGIN
  FOREACH t IN ARRAY tablolar LOOP
    EXECUTE format('ALTER TABLE erp.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY kiraci_okuma ON erp.%I FOR SELECT TO erp_app USING (firma_id = erp.aktif_firma_id())', t);
    EXECUTE format('CREATE POLICY kiraci_ekleme ON erp.%I FOR INSERT TO erp_app WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
    EXECUTE format('CREATE POLICY kiraci_guncelleme ON erp.%I FOR UPDATE TO erp_app USING (firma_id = erp.aktif_firma_id()) WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
    EXECUTE format('CREATE POLICY kiraci_silme ON erp.%I FOR DELETE TO erp_app USING (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Kontrol geçmişi, eşleşmeler ve hatalı sipariş kayıtları silinebilir (temizlik, yeniden deneme); mağaza ve site soft delete
GRANT SELECT, INSERT, UPDATE, DELETE ON erp.site_kontrolleri, erp.eticaret_urun_eslesmeleri, erp.eticaret_siparisleri TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON erp.izlenen_siteler, erp.eticaret_magazalari TO erp_app;
--> statement-breakpoint
-- Denetim kaydı: ayar niteliğindeki tablolar (kontrol geçmişi çok sık yazıldığı için hariç)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['izlenen_siteler','eticaret_magazalari','eticaret_siparisleri'] LOOP
    EXECUTE format('CREATE TRIGGER denetim AFTER INSERT OR UPDATE OR DELETE ON erp.%I FOR EACH ROW EXECUTE FUNCTION erp.denetim_tetikleyici()', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Uygulamanın bağlandığı rol şemanın sahibiyse (Supabase kurulumu: erp_sahip), yeni tablolar da ona geçer;
-- aksi hâlde sistem işlemleri bu tablolarda RLS'e takılır.
DO $$
DECLARE
  t text;
  sahip text := (SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'erp');
BEGIN
  FOREACH t IN ARRAY ARRAY['izlenen_siteler','site_kontrolleri','eticaret_magazalari','eticaret_urun_eslesmeleri','eticaret_siparisleri'] LOOP
    IF (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = format('erp.%I', t)::regclass) <> sahip THEN
      EXECUTE format('ALTER TABLE erp.%I OWNER TO %I', t, sahip);
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint
INSERT INTO erp.eklentiler (kod, ad, aciklama, kategori, surum, varsayilan_acik, gerekli_paketler)
VALUES
  ('site_izleme', 'Web Sitesi İzleme', 'Web sitelerinizin erişilebilirliğini, yanıt süresini ve SSL sertifikasının bitiş tarihini 5 dakikada bir kontrol eder; site çökünce ve SSL bitmek üzereyken haber verir.', 'diger', '1.0.0', false, NULL),
  ('woocommerce', 'WooCommerce E-ticaret', 'WooCommerce mağazanızı bağlar: ürünleri içe aktarır, stok ve fiyatı ERP''den mağazaya gönderir, mağaza siparişlerini müşterisiyle birlikte ERP''ye satış belgesi olarak alır.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme'])
ON CONFLICT (kod) DO NOTHING;
