import { and, eq } from "drizzle-orm";
import { disAktarimlar } from "@/db/schema";
import { bekleyenleriAktar, kuyrugaEkle } from "@/modules/muhasebe/servis";
import type { EklentiTanimi } from "../tipler";

/** Paraşüt muhasebe aktarımı: onaylanan faturalar kuyruğa girer, 5 dakikada bir gönderilir */
export const parasutEklentisi: EklentiTanimi = {
  kod: "parasut",
  ad: "Paraşüt Muhasebe",
  aciklama: "Onaylanan satış ve alış faturalarını cari ve ürünleriyle birlikte Paraşüt hesabınıza otomatik aktarır.",
  kategori: "finans",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  menu: [{ etiket: "Paraşüt aktarımı", yol: "/eklentiler/baglanti/parasut" }],
  olaylar: {
    "belge.onaylandi": async (b, v) => {
      if (v.tur === "fatura") await kuyrugaEkle(b.tx, b.firmaId, v.belgeId);
    },
    "belge.iptal": async (b, v) => {
      // Henüz gönderilmediyse kuyruktan çıkar; gönderildiyse Paraşüt'te elle iptal edilmeli
      await b.tx.delete(disAktarimlar).where(and(eq(disAktarimlar.belgeId, v.belgeId), eq(disAktarimlar.durum, "beklemede")));
      await b.tx
        .update(disAktarimlar)
        .set({ hata: "ERP'de iptal edildi; Paraşüt'teki kaydı elle iptal edin." })
        .where(and(eq(disAktarimlar.belgeId, v.belgeId), eq(disAktarimlar.durum, "aktarildi")));
    },
  },
  periyodik: async (b) => {
    await bekleyenleriAktar(b.vt);
  },
};
