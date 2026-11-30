import { kiraciIslemi } from "@/db";
import { ebelgeGonder } from "@/modules/ebelge/servis";
import type { Vt } from "@/modules/baglanti/servis";
import type { EklentiTanimi } from "../tipler";
import { bildirimGonder } from "../ortak";

/** e-Fatura / e-Arşiv (Nilvera): onaylanan satış faturaları istenirse kendiliğinden GİB'e gider */
export const efaturaEklentisi: EklentiTanimi = {
  kod: "efatura",
  ad: "e-Fatura / e-Arşiv (Nilvera)",
  aciklama: "Satış faturalarını Nilvera üzerinden GİB'e e-Fatura ya da e-Arşiv olarak iletir.",
  kategori: "finans",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  ayarAlanlari: [{ ad: "otomatik", etiket: "Onaylanan her satış faturasını kendiliğinden gönder", tip: "onay", varsayilan: false }],
  menu: [{ etiket: "e-Fatura", yol: "/eklentiler/baglanti/nilvera" }],
  sonrakiOlaylar: {
    "belge.onaylandi": async (b, v) => {
      if (v.tur !== "fatura" || v.yon !== "satis" || b.ayarlar.otomatik !== true) return;
      const vt: Vt = (fn) => kiraciIslemi({ firmaId: b.firmaId, kullaniciId: null }, fn);
      try {
        await ebelgeGonder(vt, { firmaId: b.firmaId, kullaniciId: b.kullaniciId }, v.belgeId);
      } catch (e) {
        await vt((tx) =>
          bildirimGonder(tx, b.firmaId, {
            baslik: `${v.belgeNo} e-belge olarak gönderilemedi`,
            mesaj: (e as Error).message.slice(0, 300),
            baglanti: `/belgeler/${v.belgeId}`,
          }),
        ).catch(() => undefined);
      }
    },
  },
};
