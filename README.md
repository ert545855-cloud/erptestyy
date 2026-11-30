# SwipeVerse ERP

Türkiye'deki KOBİ'ler (1–50 çalışan: küçük üretici, toptancı, perakende, atölye) için **bulut tabanlı, çok kiracılı** ERP.
Ürün/stok, cari, satış–satın alma (teklif → sipariş → irsaliye → fatura), hızlı satış (POS), kasa/banka, raporlar, abonelik (iyzico),
eklentiler ve firmaya özel tema.

> **Gizli / ticari yazılım — tüm hakları SwipeVerse'e aittir.** Bu depo yalnızca SwipeVerse ekibinin kullanımı içindir;
> müşteri sunucularına kurulum ekibimiz tarafından yapılır.

## Özellikler

| Alan | İçerik |
|---|---|
| Çok kiracılı yapı | Tek veritabanı, `firma_id` + **PostgreSQL Row Level Security**; her istek `SET LOCAL ROLE erp_app` + `app.firma_id` ile çalışır. Firma filtresi unutulsa bile başka firmanın verisi dönmez (testlerle doğrulanır). |
| Kiracı çözümleme | `firma.alanadi.com` (subdomain), `alanadi.com/f/firma` (path) veya **tek firma** (`single`) modu |
| Kayıt | Tek transaction: firma, sahip kullanıcı, 4 varsayılan rol + izinler, depo, KDV %1/%10/%20, birimler, kasa, 14 gün deneme, eklentiler, KVKK onayı, hoş geldin e-postası |
| Roller | Sahip, Yönetici, Personel, Muhasebe + **özel roller** (modül × eylem izin tablosu) |
| Stok | Çoklu depo, transfer, giriş/çıkış/sayım/fire; miktar **değiştirilemez hareket defterinden** hesaplanır; kamera ile barkod (zxing), etiket PDF, Excel içe aktarma |
| Cari | Müşteri/tedarikçi, VKN/TCKN doğrulama, risk limiti, ekstre, tahsilat/ödeme (nakit, havale, kart, çek), **FIFO yaşlandırma** |
| Satış/alış | Teklif → sipariş → irsaliye → fatura dönüşümü, onay (stok + cari etkisi), iptal (ters kayıt), GİB uyumlu numara (`SFT2026000000001`), PDF, e-posta ile gönderim |
| POS | Barkod/arama, sepet, nakit/kart/havale, para üstü; tek işlemde fatura + stok + tahsilat + kasa |
| Kasa/banka | Kasa, banka, POS hesapları; giriş/çıkış, virman, gün sonu raporu |
| Raporlar | Ana sayfa (günlük satış, 12 aylık ciro grafiği, kritik stok, vadesi geçenler), satış (ürün/müşteri/gün), stok değeri, kâr-zarar; **tüm listeler Excel + PDF** |
| Abonelik | Paketler veritabanında (fiyat koddan bağımsız), modül/limit kontrolü, aylık/yıllık, iyzico checkout + webhook (imza doğrulamalı, idempotent), 7 gün ek süre → salt okunur (veri silinmez) |
| Süper admin | `admin.alanadi.com`: MRR, deneme bitişleri, askıya alma, deneme uzatma, paket değiştirme, **kayıt altına alınan salt okunur destek görüntüleme modu** |
| Eklentiler | E-posta (firmanın kendi SMTP'si + şablonlar), bildirimler, kritik stok uyarısı, tahsilat hatırlatma, günlük özet, webhook (HMAC imzalı). Kendi eklentinizi yazabilirsiniz → [docs/EKLENTI-GELISTIRME.md](docs/EKLENTI-GELISTIRME.md) |
| Tema | Hazır temalar, özel ana renk, logo, köşe yuvarlaklığı, yazı tipi, yoğunluk, açık/koyu mod, özel CSS; giriş sayfası, PDF ve e-postalara da yansır |
| Güvenlik/KVKK | Scrypt şifre hash, güvenli çerez, CSRF (origin) + rate limit, **veritabanı tetikleyicili denetim kaydı**, soft delete, değiştirilemez defterler, SMTP parolası AES-256-GCM, tüm veriyi Excel'e aktarma, hesap kapatma talebi, günlük yedek |
| Arayüz | Türkçe, TL, GG.AA.YYYY; responsive + PWA (ana ekrana eklenir), açık/koyu tema |

## Teknoloji

Next.js 15 (App Router) · TypeScript (strict) · PostgreSQL 16 (veya Supabase) · Drizzle ORM · Better Auth · Tailwind CSS 4 ·
React Hook Form + Zod · pdfmake · ExcelJS · bwip-js · @zxing/browser · Nodemailer · iyzico · Vitest · Playwright · Docker Compose · Caddy

## Hızlı başlangıç (geliştirme)

```bash
git clone git@github.com:ert545855-cloud/erptestyy.git && cd erptestyy   # özel depo: erişim gerekir
npm install
cp .env.example .env          # DATABASE_URL, BETTER_AUTH_SECRET, ENCRYPTION_KEY doldurun
                              # yerelde TENANT_MODE=path ve NEXT_PUBLIC_TENANT_MODE=path önerilir
npm run db:migrate            # şema + RLS + başlangıç verileri
npm run db:seed               # örnek firma: 50 ürün, 20 cari, faturalar
npm run dev
```

Giriş: **demo@ornek.com / Demo12345** → `http://localhost:3000/f/ornek`

> `subdomain` modunu yerelde denemek için `ornek.localhost:3000` kullanabilirsiniz (tarayıcılar `*.localhost`'u çözer);
> ancak çerezler alt alanlar arasında paylaşılmadığından her alt alanda ayrıca giriş gerekir.

### Testler

```bash
npm run typecheck
TEST_DATABASE_URL=postgres://.../erp_test npm test     # birim + kiracı izolasyon testleri (DB'yi SIFIRLAR)
npx playwright install chromium && npm run test:e2e   # uçtan uca
```

İzolasyon testleri (`tests/entegrasyon/kiraci-izolasyonu.test.ts`): A firması B'nin verisini göremez/değiştiremez, bağlamsız
sorgu 0 satır döner, `firma_id` içeren **her** tabloda RLS açıktır, salt okunur modda yazma DB seviyesinde engellenir, defterler
değiştirilemez, denetim kaydı otomatik yazılır, muhasebeci birden çok firmaya üye olabilir.

## Supabase ile kullanım

Tüm tablolar ayrı **`erp`** şemasındadır (Supabase'in REST API'sine açılan `public` şemasından ayrı; `anon`/`authenticated`
rollerine erişim kapalıdır). Uygulama doğrudan PostgreSQL bağlantısıyla çalışır:

1. Supabase → Project Settings → Database → bağlantı bilgilerini alın.
2. `DATABASE_URL` = transaction pooler (6543), `DATABASE_URL_DIRECT` = session/direct (5432).
3. `npm run db:migrate` (veya migration'lar zaten uygulandıysa atlayın).

## Hostinger VPS'e kurulum (Docker Compose + Caddy)

```bash
# Sunucuda (Ubuntu 24.04):
curl -fsSL https://get.docker.com | sh
git clone git@github.com:ert545855-cloud/erptestyy.git /opt/erp && cd /opt/erp   # sunucuya salt-okunur deploy key ekleyin
cp .env.example .env && nano .env

# DNS: A kayıtları →  alanadi.com  ve  *.alanadi.com  → VPS IP

# Kendi PostgreSQL'inizle (günlük yedek dahil):
docker compose --profile yerel-db up -d --build
# Supabase ile:
docker compose up -d --build
```

- **SSL**: Caddy kök alan ve tüm firma alt alanları için otomatik sertifika alır. Varsayılan "on-demand TLS" yalnızca kayıtlı
  firmalara sertifika verir (`/api/tls-izin`). Tek wildcard sertifika için `deploy/Caddyfile` içindeki Cloudflare bölümüne bakın.
- **Zamanlanmış işler**: `cron` servisi her dakika e-posta kuyruğunu, her gün 20:00'de abonelik bakımı + eklenti görevlerini çalıştırır.
- **Yedek**: `yedek` servisi her gün `./backups` altına yedek alır (14 gün + 4 hafta + 6 ay). Geri yükleme:
  `gunzip -c backups/daily/erp-XXXX.sql.gz | docker compose exec -T db psql -U erp_owner erp`.
  Supabase kullanıyorsanız Supabase'in günlük yedekleri (Pro plan, 7 gün; PITR ile daha uzun) geçerlidir; ek olarak
  `pg_dump` ile harici yedek önerilir.
- **İzleme**: `GET /api/saglik` (DB kontrollü). Uptime Kuma / BetterStack ile 1 dk aralıkla izleyin; `docker compose logs -f app`.
- **Güncelleme**: `git pull && docker compose up -d --build` (konteyner açılışta migration'ları uygular).

### iyzico

1. iyzico panelinde Abonelik → Ürün ve her paket için aylık/yıllık **fiyatlandırma planı** oluşturun.
2. Plan referans kodlarını süper admin → Paketler ekranına girin.
3. "Merchant Subscription Notification URL": `https://alanadi.com/api/iyzico/webhook`
4. Webhook imzası (`X-IYZ-SIGNATURE-V3`) için hesabınızda imza özelliğini açtırın (entegrasyon@iyzico.com) ve `IYZICO_MERCHANT_ID` girin.

## Müşteriye özel kurulum (tek firma, müşterinin sunucusu)

```env
TENANT_MODE=single
NEXT_PUBLIC_TENANT_MODE=single
SINGLE_TENANT_SLUG=firmam
BILLING_ENABLED=false     # abonelik/deneme yok, tüm modüller ve limitler açık
```

İlk açılışta `https://alanadi.com/kayit` ile müşterinin firmasını **alt alan adı = `firmam`** olacak şekilde oluşturun.
Ardından menüleri, rolleri, temayı, e-posta şablonlarını ve eklentileri müşterinin ihtiyacına göre düzenleyin; özel
modül/entegrasyon için eklenti yazın.

## Klasör yapısı

```
src/
  app/                 Next.js sayfaları (site, f/[firma] paneli, admin, api)
  modules/             İş mantığı (servis katmanı) — stok, cari, satis, kasa, raporlar, abonelik, ayarlar, kayit, kiraci, yetki, eposta, admin
  eklentiler/          Eklenti API'si ve yerleşik eklentiler
  db/                  Drizzle şeması ve bağlantı (kiraciIslemi / sistemIslemi)
  lib/                 Para (kuruş), tarih, PDF, Excel, tema, şifreleme, auth
  components/          Arayüz bileşenleri
drizzle/               SQL migration'lar (şema + RLS + tetikleyiciler + başlangıç verisi)
tests/                 Vitest (birim, mimari, kiracı izolasyonu)
e2e/                   Playwright
deploy/                Caddyfile
docs/                  Veritabanı ve eklenti belgeleri
```

Kurallar: iş mantığı **yalnızca** `src/modules/*` servislerinde; tüm girdiler Zod ile doğrulanır (Türkçe mesajlar);
para tutarları **kuruş (integer)**; firma verisine yalnızca `kiraciIslemi` ile erişilir (`tests/mimari.test.ts` denetler).

Ayrıntılı şema: [docs/VERITABANI.md](docs/VERITABANI.md)
