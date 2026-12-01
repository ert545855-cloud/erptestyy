INSERT INTO erp.eklentiler (kod, ad, aciklama, kategori, surum, varsayilan_acik, gerekli_paketler)
VALUES
  ('amazon', 'Amazon Türkiye', 'Amazon.com.tr mağazanızı bağlar: listelemeleri eşleştirir, stok ve fiyatı ERP''den gönderir, kendi gönderdiğiniz siparişleri müşterisiyle ERP''ye alır.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme']),
  ('ciceksepeti', 'Çiçeksepeti', 'Çiçeksepeti mağazanızı bağlar: ürünleri eşleştirir, stok ve fiyatı ERP''den gönderir, siparişleri müşterisiyle ERP''ye alır.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme']),
  ('pazarama', 'Pazarama', 'Pazarama mağazanızı bağlar: ürünleri eşleştirir, stok ve fiyatı ERP''den gönderir, siparişleri müşterisiyle ERP''ye alır.', 'entegrasyon', '1.0.0', false, ARRAY['pro','isletme'])
ON CONFLICT (kod) DO NOTHING;
