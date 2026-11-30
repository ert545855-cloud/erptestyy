# Geliştirme rehberi (SwipeVerse ekibi)

1. Dal açın (`ozellik/kisa-ad`).
2. `npm run typecheck && npm test` geçmeli; kiracı verisine dokunan her değişiklik için `tests/entegrasyon` altına test ekleyin.
3. Şema değişikliği: `src/db/schema/*` düzenleyin → `npm run db:generate`. Yeni kiracı tablosu eklerseniz
   `firma_id` sütunu + RLS politikaları + GRANT'leri aynı migration'a yazın (izolasyon testi RLS'siz tabloyu yakalar).
4. İş mantığı `src/modules/<modul>/servis.ts`'te; sayfalar ve server action'lar yalnızca servisi çağırır.
5. Arayüz metinleri ve hata mesajları Türkçe; para kuruş, tarih GG.AA.YYYY.

Güvenlik açığı bildirimleri için lütfen herkese açık issue açmayın: guvenlik@swipeverse.com
