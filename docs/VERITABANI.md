# Veritabanı şeması

Tüm nesneler `erp` şemasındadır. Migration'lar: `drizzle/0000_temel_sema.sql` (tablolar, indeksler, ilişkiler) ve
`drizzle/0001_guvenlik_rls_fonksiyonlar.sql` (rol, RLS, tetikleyiciler, görünümler, başlangıç verisi).

## Güvenlik modeli

| Nesne | Açıklama |
|---|---|
| `erp_app` rolü | `NOLOGIN NOBYPASSRLS`. Bağlantı kullanıcısı her kiracı transaction'ında `SET LOCAL ROLE erp_app` yapar. |
| `app.firma_id` | `set_config(..., true)` ile transaction'a özel. Tüm kiracı politikaları `firma_id = erp.aktif_firma_id()` ile filtreler. Ayarlanmamışsa → 0 satır. |
| `erp.firma_yazilabilir()` | INSERT/UPDATE/DELETE politikalarında: firma `aktif` değilse veya `app.salt_okunur='1'` (destek görüntüleme modu) ise yazma reddedilir. |
| GRANT'ler | Varsayılan hiçbir şey. Defterler (stok/cari/kasa hareketleri) yalnızca SELECT+INSERT; ana kayıtlarda DELETE yok (soft delete); `firmalar` yalnızca belirli sütunlar güncellenebilir; kimlik tabloları kapalı. |
| `erp.degistirilemez()` | Defterler ve denetim kaydında UPDATE/DELETE'i owner için de engeller. Düzeltme = ters kayıt. |
| `erp.denetim_tetikleyici()` | 19 kritik tabloda her INSERT/UPDATE/DELETE'i `denetim_kayitlari`'na yazar: kim (`app.kullanici_id`), ne zaman, IP, eski/yeni (yalnızca değişen alanlar). |

## Tablolar

### Platform (kiracıdan bağımsız)
| Tablo | Amaç | Önemli alanlar / indeksler |
|---|---|---|
| `kullanicilar` | Better Auth kullanıcıları (bir kullanıcı birden çok firmaya üye olabilir) | `lower(email)` benzersiz, `super_admin` |
| `oturumlar`, `hesaplar`, `dogrulamalar` | Oturum, parola hash (scrypt), şifre sıfırlama token'ları | `token` benzersiz |
| `firmalar` | Kiracılar | `lower(alt_alan_adi)` benzersiz, `durum` (aktif/salt_okunur/askida/kapatildi) |
| `firma_ayarlari` | Tema (jsonb), belge önekleri, varsayılan depo, şifreli SMTP | PK = `firma_id` |
| `paketler` | Başlangıç/Pro/İşletme — fiyat (kuruş), limitler, modüller, iyzico plan ref | `kod` benzersiz |
| `abonelikler` | Firma başına 1 abonelik: durum, periyot, deneme/dönem/ek süre bitişleri | `firma_id` benzersiz, `iyzico_abonelik_ref` benzersiz |
| `abonelik_odemeleri` | Fatura geçmişi | (`firma_id`, `odeme_tarihi`) |
| `iyzico_olaylari` | Webhook kayıtları — idempotent | (`olay_tipi`, `referans`) benzersiz |
| `roller`, `rol_izinleri` | Firma bazlı roller ve modül×eylem izinleri | (`firma_id`, `kod`) benzersiz; PK (`rol_id`, `modul`, `eylem`) |
| `uyelikler` | Kullanıcı ↔ firma ↔ rol | (`firma_id`, `kullanici_id`) benzersiz |
| `davetler` | E-posta davetleri (token hash'i saklanır) | `token_hash` benzersiz |
| `denetim_kayitlari` | Değiştirilemez denetim kaydı | (`firma_id`, `created_at`), (`tablo`, `kayit_id`) |
| `kvkk_onaylari` | Açık rıza / aydınlatma / koşul onayları (sürüm + IP) | |
| `admin_erisim_kayitlari` | Süper admin görüntüleme modu erişimleri (sebep, IP, süre) | |
| `firma_talepleri` | Veri dışa aktarma / hesap kapatma talepleri | |
| `eklentiler`, `firma_eklentileri` | Eklenti kataloğu ve firma bazlı aç/kapa + ayarlar | PK (`firma_id`, `eklenti_kod`) |
| `eposta_kuyrugu` | Transaction ile birlikte yazılan giden e-postalar, yeniden deneme | kısmi indeks: bekleyenler |
| `eposta_sablonlari` | Firmanın şablon değişiklikleri | (`firma_id`, `kod`) benzersiz |
| `bildirimler`, `webhook_abonelikleri` | Uygulama içi bildirim, webhook hedefleri | |

### Stok
| Tablo | Amaç |
|---|---|
| `kdv_oranlari` | Firma KDV oranları (tam yüzde) |
| `birimler` | ADET, KG, LT, M, PK… (`ondalikli`) |
| `kategoriler` | Hiyerarşik (`ust_kategori_id`) |
| `depolar` | Firma başına tek varsayılan depo (kısmi benzersiz indeks) |
| `urunler` | Stok kodu ve barkod firma içinde benzersiz (silinmemişler arasında); alış/satış fiyatı **kuruş**, `kdv_dahil` |
| `stok_hareketleri` | **Değiştirilemez defter**; `miktar numeric(18,3)` işaretli. Tip: giriş, çıkış, sayım, fire, transfer±, satış, alış, iadeler |
| `depo_transferleri` | Transfer başlığı (iki hareket bağlanır) |
| `stok_bakiyeleri` (görünüm) | Σ miktar — `security_invoker` ile RLS altında |

### Cari
| Tablo | Amaç |
|---|---|
| `cariler` | Müşteri/tedarikçi; VKN veya TCKN, risk limiti (kuruş), vade günü |
| `cari_hareketler` | **Değiştirilemez defter**: borç/alacak (kuruş), vade tarihi, belge/tahsilat bağlantısı |
| `tahsilat_odemeler` | Nakit, havale, kredi kartı, çek (no + vade); kasa hesabına bağlanabilir |
| `cari_bakiyeleri` (görünüm) | Σ borç − Σ alacak |

### Satış ve satın alma
| Tablo | Amaç |
|---|---|
| `belgeler` | Teklif/sipariş/irsaliye/fatura × satış/alış; `kaynak_belge_id` ile akış zinciri; toplamlar kuruş; `pos_satisi` |
| `belge_satirlari` | Miktar (3 ondalık), birim fiyat (KDV hariç, kuruş), iskonto (%×100), KDV oranı, tutar |
| `belge_numara_sayaclari` | Firma+tür+yön+yıl bazlı sayaç; `erp.sonraki_belge_no()` ile yarışa dayanıklı |

### Kasa
| Tablo | Amaç |
|---|---|
| `kasa_hesaplari` | Kasa / banka (IBAN) / POS |
| `kasa_hareketleri` | **Değiştirilemez defter**, işaretli tutar; kaynak: manuel, tahsilat, ödeme, pos, transfer, açılış, iptal |
| `kasa_bakiyeleri` (görünüm) | Σ tutar |

## Para ve miktar

- Para: **integer kuruş** (float yok). Hesaplar `src/lib/para.ts` içinde tam sayı aritmetiği ve "yarım yukarı" yuvarlama ile yapılır.
- Miktar: `numeric(18,3)` (kg/lt/m için 3 ondalık).
- Tarih: `date` (iş tarihi) ve `timestamptz` (olay zamanı); arayüzde GG.AA.YYYY, saat dilimi Europe/Istanbul.
