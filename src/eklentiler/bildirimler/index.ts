import { tl } from "@/lib/para";
import type { EklentiTanimi } from "../tipler";
import { bildirimGonder } from "../ortak";

export const bildirimEklentisi: EklentiTanimi = {
  kod: "bildirimler",
  ad: "Uygulama İçi Bildirimler",
  aciklama: "Önemli olaylarda (kritik stok, yeni fatura, tahsilat) kullanıcılara bildirim.",
  kategori: "iletisim",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  olaylar: {
    "belge.onaylandi": async (b, v) => {
      if (v.tur !== "fatura") return;
      await bildirimGonder(b.tx, b.firmaId, {
        baslik: v.yon === "satis" ? "Satış faturası onaylandı" : "Alış faturası onaylandı",
        mesaj: `${v.belgeNo} — ${tl(v.genelToplamKurus)}`,
        baglanti: `/belgeler/${v.belgeId}`,
      });
    },
    "tahsilat.kaydedildi": async (b, v) => {
      await bildirimGonder(b.tx, b.firmaId, {
        baslik: v.yon === "tahsilat" ? "Tahsilat alındı" : "Ödeme yapıldı",
        mesaj: tl(v.tutarKurus),
        baglanti: `/cariler/${v.cariId}`,
      });
    },
  },
  menu: [{ etiket: "Bildirimler", yol: "/bildirimler" }],
};
