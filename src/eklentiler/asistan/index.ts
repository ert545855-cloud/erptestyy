import type { EklentiTanimi } from "../tipler";

/** Yapay zekâ asistanı: firmanın verisine Türkçe soru sorma ve fiş/fatura fotoğrafından taslak alış faturası */
export const asistanEklentisi: EklentiTanimi = {
  kod: "asistan",
  ad: "Yapay Zekâ Asistanı",
  aciklama: "“Bu ay en çok ne sattım?”, “Kim borçlu?” gibi soruları verinizden yanıtlar; fiş ve fatura fotoğrafını taslak alış faturasına çevirir.",
  kategori: "raporlama",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  menu: [{ etiket: "Asistan", yol: "/asistan" }],
};
