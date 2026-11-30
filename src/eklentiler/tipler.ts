import type { z } from "zod";
import type { Tx } from "@/db";

/**
 * EKLENTİ API'si (firmaya özel kurulumlarda geliştiriciler için)
 * Yeni bir eklenti: src/eklentiler/<kod>/index.ts içinde EklentiTanimi dışa aktarın,
 * src/eklentiler/kayit-defteri.ts'e ekleyin ve eklentiler tablosuna bir satır ekleyen
 * migration yazın. Ayrıntılar: docs/EKLENTI-GELISTIRME.md
 */

export type OlayVerileri = {
  "belge.onaylandi": { belgeId: string; tur: string; yon: string; belgeNo: string; cariId: string | null; genelToplamKurus: number };
  "belge.iptal": { belgeId: string; belgeNo: string };
  "pos.satis": { belgeId: string; belgeNo: string; genelToplamKurus: number };
  "stok.hareket": { urunIdleri: string[] };
  "cari.olusturuldu": { cariId: string; unvan: string };
  "tahsilat.kaydedildi": { id: string; cariId: string; yon: "tahsilat" | "odeme"; tutarKurus: number };
  "urun.olusturuldu": { urunId: string; ad: string };
};

export type OlayAdi = keyof OlayVerileri;

export type EklentiBaglami = {
  tx: Tx;
  firmaId: string;
  kullaniciId: string | null;
  ayarlar: Record<string, unknown>;
  /** Firma panelinin tam adresi (e-posta bağlantıları için) */
  adres: (yol?: string) => string;
};

export type AyarAlani = {
  ad: string;
  etiket: string;
  tip: "metin" | "sayi" | "onay" | "eposta" | "secim";
  secenekler?: { deger: string; etiket: string }[];
  aciklama?: string;
  varsayilan?: string | number | boolean;
};

export type EklentiTanimi = {
  kod: string;
  ad: string;
  aciklama: string;
  kategori: "iletisim" | "stok" | "finans" | "raporlama" | "entegrasyon" | "diger";
  surum: string;
  yazar: string;
  ayarAlanlari?: AyarAlani[];
  ayarSemasi?: z.ZodType<Record<string, unknown>>;
  /** Transaction İÇİNDE çalışır (bildirim, e-posta kuyruğu gibi DB işleri). Hata → tüm işlem geri alınır. */
  olaylar?: { [O in OlayAdi]?: (b: EklentiBaglami, veri: OlayVerileri[O]) => Promise<void> };
  /** Transaction tamamlandıktan SONRA çalışır (HTTP çağrıları gibi). Hata işlemi etkilemez. */
  sonrakiOlaylar?: {
    [O in OlayAdi]?: (b: Omit<EklentiBaglami, "tx"> & { webhooklar: WebhookOzeti[] }, veri: OlayVerileri[O]) => Promise<void>;
  };
  /** Günlük zamanlanmış görev (/api/cron/gunluk) */
  gunluk?: (b: EklentiBaglami) => Promise<void>;
  /**
   * 5 dakikada bir çalışan görev (/api/cron/izleme). Ağ çağrıları uzun sürebileceği için transaction AÇIK GELMEZ:
   * veritabanı işleri için b.vt(fn) ile kısa transaction'lar açın (kiracı bağlamında, RLS altında).
   */
  periyodik?: (b: Omit<EklentiBaglami, "tx"> & { vt: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T> }) => Promise<void>;
  /** Panel menüsüne eklenecek bağlantılar */
  menu?: { etiket: string; yol: string }[];
};

export type WebhookOzeti = { id: string; url: string; olaylar: string[]; gizliAnahtar: string };
