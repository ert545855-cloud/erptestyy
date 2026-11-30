import { and, eq, sql } from "drizzle-orm";
import { tahsilatOdemeler } from "@/db/schema";
import { tl } from "@/lib/para";
import { bugunIso, tarihYazi } from "@/lib/tarih";
import { anaSayfaOzeti } from "@/modules/raporlar/servis";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import type { EklentiTanimi } from "../tipler";
import { yoneticiler } from "../ortak";

export const gunlukOzetEklentisi: EklentiTanimi = {
  kod: "gunluk_ozet",
  ad: "Günlük Özet E-postası",
  aciklama: "Her akşam günlük satış, tahsilat ve kasa özetini yöneticilere gönderir.",
  kategori: "raporlama",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  ayarAlanlari: [{ ad: "ekAlici", etiket: "Ek alıcı e-posta (isteğe bağlı)", tip: "eposta" }],
  gunluk: async (b) => {
    const bugun = bugunIso();
    const o = await anaSayfaOzeti(b.tx);
    const [t] = await b.tx
      .select({ toplam: sql<number>`coalesce(sum(${tahsilatOdemeler.tutarKurus}), 0)::bigint` })
      .from(tahsilatOdemeler)
      .where(and(eq(tahsilatOdemeler.tarih, bugun), eq(tahsilatOdemeler.yon, "tahsilat")));
    const alicilar = new Set((await yoneticiler(b.tx, b.firmaId)).map((y) => y.eposta));
    if (typeof b.ayarlar.ekAlici === "string" && b.ayarlar.ekAlici.includes("@")) alicilar.add(b.ayarlar.ekAlici);
    for (const alici of alicilar) {
      await epostaKuyrugaEkle(b.tx, {
        firmaId: b.firmaId,
        alici,
        sablon: "gunluk_ozet",
        veri: {
          tarih: tarihYazi(bugun),
          satis: `${tl(o.gunlukSatisKurus)} (${o.gunlukSatisAdedi} fatura)`,
          tahsilat: tl(Number(t?.toplam ?? 0)),
          kasa: tl(o.kasaToplamKurus),
          kritik_sayisi: o.kritikStoklar.length,
        },
      });
    }
  },
};
