-- =====================================================================
--  ÇOK KİRACILI GÜVENLİK KATMANI
--  * erp_app: uygulamanın kiracı işlemlerinde geçtiği, RLS'i atlayamayan rol
--  * Her istek:  BEGIN; SET LOCAL ROLE erp_app;
--                SELECT set_config('app.firma_id', '<uuid>', true); ... COMMIT;
--  * app.firma_id ayarlanmamışsa hiçbir kiracı satırı görünmez / yazılamaz.
-- =====================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_app') THEN
    CREATE ROLE erp_app NOLOGIN NOBYPASSRLS NOINHERIT;
  END IF;
END $$;
--> statement-breakpoint
GRANT erp_app TO CURRENT_USER;
--> statement-breakpoint
GRANT USAGE ON SCHEMA erp TO erp_app;
--> statement-breakpoint
DO $$
BEGIN
  -- Supabase: erp şeması REST/GraphQL API rollerine kapalı kalsın
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA erp FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA erp FROM authenticated';
  END IF;
END $$;
--> statement-breakpoint

-- ---------------------------------------------------------------------
--  Bağlam yardımcıları
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp.aktif_firma_id() RETURNS uuid
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT nullif(current_setting('app.firma_id', true), '')::uuid
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.aktif_kullanici_id() RETURNS text
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT nullif(current_setting('app.kullanici_id', true), '')
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.guvenli_inet(p text) RETURNS inet
LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  RETURN nullif(p, '')::inet;
EXCEPTION WHEN others THEN
  RETURN NULL;
END $$;
--> statement-breakpoint

-- Firma yazılabilir mi? (aktif durumda ve görüntüleme/salt okunur modunda değil)
CREATE OR REPLACE FUNCTION erp.firma_yazilabilir() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = erp, pg_temp AS $$
  SELECT coalesce(current_setting('app.salt_okunur', true), '') <> '1'
     AND EXISTS (
       SELECT 1 FROM erp.firmalar f
        WHERE f.id = erp.aktif_firma_id()
          AND f.durum = 'aktif'
          AND f.deleted_at IS NULL
     )
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------------
--  Kiracı tablolarında RLS (firma_id = app.firma_id)
-- ---------------------------------------------------------------------
DO $$
DECLARE
  t text;
  kiraci_tablolari text[] := ARRAY[
    'firma_ayarlari','abonelikler','abonelik_odemeleri','roller','rol_izinleri','uyelikler',
    'davetler','denetim_kayitlari','kvkk_onaylari','admin_erisim_kayitlari','firma_talepleri',
    'firma_eklentileri','eposta_kuyrugu','eposta_sablonlari','bildirimler','webhook_abonelikleri',
    'kdv_oranlari','birimler','kategoriler','depolar','urunler','depo_transferleri','stok_hareketleri',
    'cariler','cari_hareketler','tahsilat_odemeler',
    'belgeler','belge_satirlari','belge_numara_sayaclari',
    'kasa_hesaplari','kasa_hareketleri'
  ];
BEGIN
  FOREACH t IN ARRAY kiraci_tablolari LOOP
    EXECUTE format('ALTER TABLE erp.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY kiraci_okuma ON erp.%I FOR SELECT TO erp_app USING (firma_id = erp.aktif_firma_id())', t);
    EXECUTE format(
      'CREATE POLICY kiraci_ekleme ON erp.%I FOR INSERT TO erp_app WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
    EXECUTE format(
      'CREATE POLICY kiraci_guncelleme ON erp.%I FOR UPDATE TO erp_app USING (firma_id = erp.aktif_firma_id()) WITH CHECK (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
    EXECUTE format(
      'CREATE POLICY kiraci_silme ON erp.%I FOR DELETE TO erp_app USING (firma_id = erp.aktif_firma_id() AND erp.firma_yazilabilir())', t);
  END LOOP;
END $$;
--> statement-breakpoint

-- firmalar: kiracı yalnızca kendi kaydını görür, sınırlı alanları güncelleyebilir
ALTER TABLE erp.firmalar ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY kiraci_okuma ON erp.firmalar FOR SELECT TO erp_app USING (id = erp.aktif_firma_id());
--> statement-breakpoint
CREATE POLICY kiraci_guncelleme ON erp.firmalar FOR UPDATE TO erp_app
  USING (id = erp.aktif_firma_id()) WITH CHECK (id = erp.aktif_firma_id() AND erp.firma_yazilabilir());
--> statement-breakpoint

-- kullanicilar: yalnızca aynı firmanın üyeleri, hassas olmayan sütunlar
ALTER TABLE erp.kullanicilar ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY firma_uyeleri ON erp.kullanicilar FOR SELECT TO erp_app
  USING (id IN (SELECT u.kullanici_id FROM erp.uyelikler u WHERE u.firma_id = erp.aktif_firma_id()));
--> statement-breakpoint

-- Kimlik tabloları ve webhook olayları: erp_app'e tamamen kapalı (RLS açık, politika yok)
ALTER TABLE erp.oturumlar ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE erp.hesaplar ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE erp.dogrulamalar ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE erp.iyzico_olaylari ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

-- Global kataloglar: herkes okuyabilir
ALTER TABLE erp.paketler ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY herkes_okur ON erp.paketler FOR SELECT TO erp_app USING (true);
--> statement-breakpoint
ALTER TABLE erp.eklentiler ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY herkes_okur ON erp.eklentiler FOR SELECT TO erp_app USING (true);
--> statement-breakpoint

-- ---------------------------------------------------------------------
--  Yetkiler (GRANT). Varsayılan: hiçbir şey. Yalnızca gerekenler açılır.
-- ---------------------------------------------------------------------
GRANT SELECT ON erp.paketler, erp.eklentiler TO erp_app;
--> statement-breakpoint
GRANT SELECT (id, name, email, image, telefon) ON erp.kullanicilar TO erp_app;
--> statement-breakpoint
GRANT SELECT ON erp.firmalar TO erp_app;
--> statement-breakpoint
GRANT UPDATE (ad, vergi_no, vergi_dairesi, adres, telefon, eposta, logo_url, kapatma_talebi_at, updated_at)
  ON erp.firmalar TO erp_app;
--> statement-breakpoint
-- Tam CRUD (silme yalnızca bağlantı/ayar tablolarında)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  erp.rol_izinleri, erp.davetler, erp.bildirimler, erp.webhook_abonelikleri,
  erp.eposta_sablonlari, erp.firma_eklentileri, erp.belge_satirlari
TO erp_app;
--> statement-breakpoint
-- Soft delete: DELETE yok, yalnızca deleted_at güncellenir
GRANT SELECT, INSERT, UPDATE ON
  erp.firma_ayarlari, erp.roller, erp.uyelikler,
  erp.kdv_oranlari, erp.birimler, erp.kategoriler, erp.depolar, erp.urunler,
  erp.cariler, erp.tahsilat_odemeler, erp.belgeler, erp.belge_numara_sayaclari,
  erp.kasa_hesaplari
TO erp_app;
--> statement-breakpoint
-- Değiştirilemez defterler: yalnızca okuma + ekleme
GRANT SELECT, INSERT ON
  erp.stok_hareketleri, erp.cari_hareketler, erp.kasa_hareketleri, erp.depo_transferleri,
  erp.eposta_kuyrugu, erp.firma_talepleri
TO erp_app;
--> statement-breakpoint
-- Yalnızca okuma
GRANT SELECT ON
  erp.abonelikler, erp.abonelik_odemeleri, erp.denetim_kayitlari,
  erp.kvkk_onaylari, erp.admin_erisim_kayitlari
TO erp_app;
--> statement-breakpoint

-- ---------------------------------------------------------------------
--  Değiştirilemez kayıtlar (defterler + denetim kaydı)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp.degistirilemez() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF coalesce(current_setting('app.firma_silme', true), '') = '1' AND TG_OP = 'DELETE' THEN
    RETURN OLD; -- yalnızca KVKK kapsamında firma tamamen silinirken
  END IF;
  RAISE EXCEPTION 'Bu kayıt değiştirilemez (%). Düzeltme için ters kayıt oluşturun.', TG_TABLE_NAME
    USING ERRCODE = 'P0001';
END $$;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['stok_hareketleri','cari_hareketler','kasa_hareketleri','denetim_kayitlari'] LOOP
    EXECUTE format(
      'CREATE TRIGGER degistirilemez BEFORE UPDATE OR DELETE ON erp.%I FOR EACH ROW EXECUTE FUNCTION erp.degistirilemez()', t);
  END LOOP;
END $$;
--> statement-breakpoint

-- ---------------------------------------------------------------------
--  Denetim kaydı (audit log): kim, ne zaman, ne değişti — otomatik
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp.denetim_tetikleyici() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = erp, pg_temp AS $$
DECLARE
  v_eski jsonb;
  v_yeni jsonb;
  v_satir jsonb;
  v_firma uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_yeni := to_jsonb(NEW);
    v_satir := v_yeni;
  ELSIF TG_OP = 'DELETE' THEN
    v_eski := to_jsonb(OLD);
    v_satir := v_eski;
  ELSE
    v_satir := to_jsonb(NEW);
    SELECT jsonb_object_agg(n.key, n.value) INTO v_yeni
      FROM jsonb_each(to_jsonb(NEW)) n
     WHERE (to_jsonb(OLD) -> n.key) IS DISTINCT FROM n.value
       AND n.key <> 'updated_at';
    IF v_yeni IS NULL THEN
      RETURN NEW; -- gerçek değişiklik yok
    END IF;
    SELECT jsonb_object_agg(o.key, o.value) INTO v_eski
      FROM jsonb_each(to_jsonb(OLD)) o
     WHERE v_yeni ? o.key;
  END IF;

  -- Parola/şifreli alanları kayda düşme
  v_eski := v_eski - 'smtp';
  v_yeni := v_yeni - 'smtp';

  IF TG_TABLE_NAME = 'firmalar' THEN
    v_firma := (v_satir ->> 'id')::uuid;
  ELSE
    v_firma := coalesce((v_satir ->> 'firma_id')::uuid, erp.aktif_firma_id());
  END IF;

  INSERT INTO erp.denetim_kayitlari
    (firma_id, kullanici_id, eylem, tablo, kayit_id, eski, yeni, ip, kullanici_ajani, admin_goruntuleme)
  VALUES (
    v_firma,
    erp.aktif_kullanici_id(),
    CASE
      WHEN TG_OP = 'UPDATE' AND (v_yeni ? 'deleted_at') AND (v_yeni ->> 'deleted_at') IS NOT NULL THEN 'sil'
      WHEN TG_OP = 'INSERT' THEN 'ekle'
      WHEN TG_OP = 'UPDATE' THEN 'guncelle'
      ELSE 'kalici_sil'
    END,
    TG_TABLE_NAME,
    coalesce(v_satir ->> 'id', v_satir ->> 'firma_id'),
    v_eski,
    v_yeni,
    erp.guvenli_inet(current_setting('app.ip', true)),
    nullif(current_setting('app.kullanici_ajani', true), ''),
    coalesce(current_setting('app.admin_goruntuleme', true), '') = '1'
  );
  RETURN coalesce(NEW, OLD);
END $$;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'firmalar','firma_ayarlari','abonelikler','roller','rol_izinleri','uyelikler','davetler',
    'firma_eklentileri','webhook_abonelikleri','eposta_sablonlari',
    'kdv_oranlari','birimler','kategoriler','depolar','urunler',
    'cariler','tahsilat_odemeler','belgeler','kasa_hesaplari'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER denetim AFTER INSERT OR UPDATE OR DELETE ON erp.%I FOR EACH ROW EXECUTE FUNCTION erp.denetim_tetikleyici()', t);
  END LOOP;
END $$;
--> statement-breakpoint

-- ---------------------------------------------------------------------
--  Bakiye görünümleri (security_invoker → RLS geçerli)
-- ---------------------------------------------------------------------
CREATE VIEW erp.stok_bakiyeleri WITH (security_invoker = true) AS
SELECT h.firma_id, h.urun_id, h.depo_id,
       sum(h.miktar)::numeric(18,3) AS miktar,
       max(h.tarih) AS son_hareket
  FROM erp.stok_hareketleri h
 GROUP BY h.firma_id, h.urun_id, h.depo_id;
--> statement-breakpoint
CREATE VIEW erp.cari_bakiyeleri WITH (security_invoker = true) AS
SELECT h.firma_id, h.cari_id,
       sum(h.borc_kurus)::bigint   AS borc_kurus,
       sum(h.alacak_kurus)::bigint AS alacak_kurus,
       (sum(h.borc_kurus) - sum(h.alacak_kurus))::bigint AS bakiye_kurus
  FROM erp.cari_hareketler h
 GROUP BY h.firma_id, h.cari_id;
--> statement-breakpoint
CREATE VIEW erp.kasa_bakiyeleri WITH (security_invoker = true) AS
SELECT h.firma_id, h.hesap_id, sum(h.tutar_kurus)::bigint AS bakiye_kurus
  FROM erp.kasa_hareketleri h
 GROUP BY h.firma_id, h.hesap_id;
--> statement-breakpoint
GRANT SELECT ON erp.stok_bakiyeleri, erp.cari_bakiyeleri, erp.kasa_bakiyeleri TO erp_app;
--> statement-breakpoint

-- ---------------------------------------------------------------------
--  Belge numarası (yarış durumuna karşı güvenli, firma + tür + yön + yıl bazlı)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp.sonraki_belge_no(p_tur erp.belge_turu, p_yon erp.belge_yonu, p_yil int)
RETURNS int LANGUAGE sql AS $$
  INSERT INTO erp.belge_numara_sayaclari AS s (firma_id, tur, yon, yil, son_no)
  VALUES (erp.aktif_firma_id(), p_tur, p_yon, p_yil, 1)
  ON CONFLICT (firma_id, tur, yon, yil) DO UPDATE SET son_no = s.son_no + 1
  RETURNING son_no
$$;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION
  erp.aktif_firma_id(), erp.aktif_kullanici_id(), erp.firma_yazilabilir(),
  erp.sonraki_belge_no(erp.belge_turu, erp.belge_yonu, int)
TO erp_app;
--> statement-breakpoint

-- ---------------------------------------------------------------------
--  Başlangıç verileri: paketler ve eklenti kataloğu
--  (fiyatlar kuruş cinsinden; süper admin panelinden değiştirilebilir)
-- ---------------------------------------------------------------------
INSERT INTO erp.paketler (kod, ad, aciklama, aylik_fiyat_kurus, yillik_fiyat_kurus,
                          kullanici_limiti, urun_limiti, depo_limiti, moduller, ozellikler, sira)
VALUES
  ('baslangic', 'Başlangıç', 'Tek kullanıcılı küçük işletmeler için', 49900, 499000,
   1, 500, 1, ARRAY['stok','cari'],
   '["1 kullanıcı","Stok ve cari takibi","500 ürüne kadar","E-posta desteği"]'::jsonb, 1),
  ('pro', 'Pro', 'Büyüyen işletmeler için tüm modüller', 99900, 999000,
   5, 5000, 1, ARRAY['stok','cari','satis','kasa','raporlar','eklentiler'],
   '["5 kullanıcı","Tüm modüller","5.000 ürüne kadar","Eklentiler"]'::jsonb, 2),
  ('isletme', 'İşletme', 'Çok depolu, sınırsız kullanıcılı işletmeler için', 199900, 1999000,
   NULL, NULL, NULL, ARRAY['stok','cari','satis','kasa','raporlar','eklentiler','coklu_depo'],
   '["Sınırsız kullanıcı","Çoklu depo","Sınırsız ürün","Öncelikli destek"]'::jsonb, 3)
ON CONFLICT (kod) DO NOTHING;
--> statement-breakpoint
INSERT INTO erp.eklentiler (kod, ad, aciklama, kategori, surum, varsayilan_acik, gerekli_paketler)
VALUES
  ('eposta', 'E-posta', 'Firmanın kendi SMTP hesabıyla fatura, teklif ve hatırlatma e-postaları; özelleştirilebilir şablonlar.', 'iletisim', '1.0.0', true, NULL),
  ('bildirimler', 'Uygulama İçi Bildirimler', 'Önemli olaylarda (kritik stok, yeni fatura, tahsilat) kullanıcılara bildirim.', 'iletisim', '1.0.0', true, NULL),
  ('kritik_stok', 'Kritik Stok Uyarısı', 'Stok kritik seviyenin altına düştüğünde e-posta ve bildirim gönderir.', 'stok', '1.0.0', true, NULL),
  ('tahsilat_hatirlatma', 'Tahsilat Hatırlatma', 'Vadesi geçen alacaklar için müşterilere otomatik hatırlatma e-postası.', 'finans', '1.0.0', false, ARRAY['pro','isletme']),
  ('gunluk_ozet', 'Günlük Özet E-postası', 'Her akşam günlük satış, tahsilat ve kasa özetini yöneticilere gönderir.', 'raporlama', '1.0.0', false, ARRAY['pro','isletme']),
  ('webhook', 'Webhook Entegrasyonu', 'Fatura, cari, stok olaylarını kendi sistemlerinize (muhasebe, e-ticaret, n8n, Zapier) HTTP ile iletir.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme'])
ON CONFLICT (kod) DO NOTHING;
