import { takipleriGuncelle } from "@/modules/kargo/servis";
import type { EklentiTanimi } from "../tipler";

/** Kargo entegrasyonu (Geliver): etiket hazırlık ekranından alınır; takip 5 dakikada bir yenilenir */
export const kargoEklentisi: EklentiTanimi = {
  kod: "kargo",
  ad: "Kargo Entegrasyonu (Geliver)",
  aciklama: "Yurtiçi, Aras, MNG, PTT, Sürat ve diğer kargo firmalarından tek tıkla etiket; takip numarası siparişe yazılır, kargo teslim alınca müşteri bilgilendirilir.",
  kategori: "entegrasyon",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  menu: [{ etiket: "Kargo bağlantısı", yol: "/eklentiler/baglanti/geliver" }],
  periyodik: async (b) => {
    await takipleriGuncelle(b.vt, b.firmaId);
  },
};
