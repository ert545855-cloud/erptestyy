import { and, eq, gte, sql } from "drizzle-orm";
import { epostaKuyrugu } from "@/db/schema";
import { tl } from "@/lib/para";
import { bugunIso, gunFarki, tarihYazi } from "@/lib/tarih";
import { yaslandirma } from "@/modules/cari/servis";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import type { EklentiTanimi } from "../tipler";

export const tahsilatHatirlatmaEklentisi: EklentiTanimi = {
  kod: "tahsilat_hatirlatma",
  ad: "Tahsilat Hatırlatma",
  aciklama: "Vadesi geçen alacaklar için müşterilere otomatik hatırlatma e-postası.",
  kategori: "finans",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  ayarAlanlari: [
    { ad: "gecikmeGun", etiket: "Vadeden kaç gün sonra hatırlatılsın?", tip: "sayi", varsayilan: 3 },
    { ad: "tekrarGun", etiket: "Kaç günde bir tekrar edilsin?", tip: "sayi", varsayilan: 7 },
    { ad: "altLimit", etiket: "En az bakiye (TL)", tip: "sayi", varsayilan: 100 },
  ],
  gunluk: async (b) => {
    const gecikme = Number(b.ayarlar.gecikmeGun ?? 3);
    const tekrar = Number(b.ayarlar.tekrarGun ?? 7);
    const altLimitKurus = Number(b.ayarlar.altLimit ?? 100) * 100;
    const bugun = bugunIso();
    const liste = await yaslandirma(b.tx, bugun);

    for (const c of liste) {
      const gecmis = c.g0_30 + c.g31_60 + c.g61_90 + c.g90_ustu;
      if (!c.eposta || !c.enEskiVade || gecmis < altLimitKurus) continue;
      if (gunFarki(c.enEskiVade, bugun) < gecikme) continue;

      // Son "tekrar" gün içinde bu adrese hatırlatma gitmiş mi?
      const [son] = await b.tx
        .select({ n: sql<number>`count(*)::int` })
        .from(epostaKuyrugu)
        .where(
          and(
            eq(epostaKuyrugu.sablon, "tahsilat_hatirlatma"),
            eq(epostaKuyrugu.alici, c.eposta),
            gte(epostaKuyrugu.createdAt, sql`now() - make_interval(days => ${tekrar})`),
          ),
        );
      if ((son?.n ?? 0) > 0) continue;

      await epostaKuyrugaEkle(b.tx, {
        firmaId: b.firmaId,
        alici: c.eposta,
        sablon: "tahsilat_hatirlatma",
        veri: { cari: c.unvan, tutar: tl(gecmis), vade: tarihYazi(c.enEskiVade) },
      });
    }
  },
};
