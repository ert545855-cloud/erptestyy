import { belgeEpostala } from "@/modules/satis/pdf";
import { BelgeHatasi } from "@/modules/satis/servis";
import type { EklentiTanimi } from "../tipler";

/**
 * E-posta eklentisi: firmanın kendi SMTP hesabı (Ayarlar → E-posta) ve şablonları.
 * Açıkken belge ekranlarında "E-posta ile gönder" düğmesi görünür.
 * SMTP tanımlı değilse sistem SMTP'si (SwipeVerse) kullanılır.
 */
export const epostaEklentisi: EklentiTanimi = {
  kod: "eposta",
  ad: "E-posta",
  aciklama:
    "Firmanın kendi SMTP hesabıyla fatura, teklif ve hatırlatma e-postaları; özelleştirilebilir şablonlar.",
  kategori: "iletisim",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  ayarAlanlari: [
    {
      ad: "faturaOtomatikGonder",
      etiket: "Onaylanan satış faturasını müşteriye otomatik e-postala",
      tip: "onay",
      varsayilan: false,
    },
    { ad: "bilgiKopyasi", etiket: "Giden e-postaların gizli kopyası (BCC)", tip: "eposta" },
  ],
  olaylar: {
    "belge.onaylandi": async (b, v) => {
      if (b.ayarlar.faturaOtomatikGonder !== true) return;
      if (v.tur !== "fatura" || v.yon !== "satis") return;
      try {
        await belgeEpostala(b.tx, b.firmaId, v.belgeId);
      } catch (e) {
        if (!(e instanceof BelgeHatasi)) throw e; // e-postası olmayan cari: sessizce geç
      }
    },
  },
  menu: [{ etiket: "E-posta ayarları", yol: "/ayarlar/eposta" }],
};
