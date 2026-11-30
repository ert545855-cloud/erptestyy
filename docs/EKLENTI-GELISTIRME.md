# Eklenti geliştirme

Eklentiler, çekirdek koda dokunmadan ERP'ye yeni davranış eklemenin yoludur: bildirim, e-posta, entegrasyon,
zamanlanmış görev. Her firma eklentiyi **Eklentiler** ekranından açıp kapatır ve ayarlarını girer.

## 1) Eklentiyi yazın

`src/eklentiler/whatsapp-bildirim/index.ts`:

```ts
import type { EklentiTanimi } from "../tipler";
import { tl } from "@/lib/para";

export const whatsappEklentisi: EklentiTanimi = {
  kod: "whatsapp_bildirim",
  ad: "WhatsApp Bildirimi",
  aciklama: "Satış faturası onaylanınca yöneticiye WhatsApp mesajı gönderir.",
  kategori: "iletisim",
  surum: "1.0.0",
  yazar: "Firmanız",
  ayarAlanlari: [
    { ad: "telefon", etiket: "Bildirim gidecek numara", tip: "metin" },
    { ad: "esik", etiket: "En az tutar (TL)", tip: "sayi", varsayilan: 0 },
  ],

  // Transaction İÇİNDE: DB'ye yazabilir. Hata fırlatırsa tüm işlem geri alınır.
  olaylar: {
    "belge.onaylandi": async (b, v) => {
      // b.tx kiracı transaction'ıdır (RLS altında) — yalnızca bu firmanın verisini görür
    },
  },

  // Commit'ten SONRA: HTTP çağrıları burada yapılır. Hata işlemi etkilemez.
  sonrakiOlaylar: {
    "belge.onaylandi": async (b, v) => {
      if (v.yon !== "satis" || v.genelToplamKurus < Number(b.ayarlar.esik ?? 0) * 100) return;
      await fetch("https://api.ornek-whatsapp.com/mesaj", {
        method: "POST",
        body: JSON.stringify({ to: b.ayarlar.telefon, text: `${v.belgeNo}: ${tl(v.genelToplamKurus)}` }),
      });
    },
  },

  // Her gün 20:00'de (cron) firma başına bir kez çalışır
  gunluk: async (b) => {},

  menu: [{ etiket: "WhatsApp ayarları", yol: "/eklentiler" }],
};
```

## 2) Kaydedin

`src/eklentiler/kayit-defteri.ts` → `EKLENTILER` dizisine ekleyin.

## 3) Kataloğa ekleyin (migration)

```bash
npx drizzle-kit generate --custom --name whatsapp_eklentisi
```

```sql
INSERT INTO erp.eklentiler (kod, ad, aciklama, kategori, surum, varsayilan_acik, gerekli_paketler)
VALUES ('whatsapp_bildirim', 'WhatsApp Bildirimi', 'Satış faturası onaylanınca…', 'iletisim', '1.0.0', false, NULL)
ON CONFLICT (kod) DO NOTHING;
```

## Olaylar

| Olay | Veri |
|---|---|
| `belge.onaylandi` | belgeId, tur, yon, belgeNo, cariId, genelToplamKurus |
| `belge.iptal` | belgeId, belgeNo |
| `pos.satis` | belgeId, belgeNo, genelToplamKurus |
| `stok.hareket` | urunIdleri |
| `cari.olusturuldu` | cariId, unvan |
| `tahsilat.kaydedildi` | id, cariId, yon, tutarKurus |
| `urun.olusturuldu` | urunId, ad |

Yeni olay eklemek için `src/eklentiler/tipler.ts` → `OlayVerileri`'ne ekleyin ve ilgili servisten `olay.yay(tx, "...", veri)` çağırın.

## Kurallar

- Tutarlar kuruş (integer). Biçimlendirme için `tl()` / `tutarYazi()`.
- `b.tx` her zaman kiracı transaction'ıdır; `sistemIslemi` kullanmayın (RLS'i atlar; mimari testi engeller).
- Dış HTTP çağrıları yalnızca `sonrakiOlaylar` içinde; zaman aşımı koyun (`AbortSignal.timeout`).
- Kullanıcıdan URL alıyorsanız SSRF'e karşı doğrulayın (bkz. `webhookUrlGuvenli`).
