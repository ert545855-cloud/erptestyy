import { and, eq, gte, sql } from "drizzle-orm";
import { epostaKuyrugu } from "@/db/schema";
import { tl } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import { hatirlatmaAdaylari, mesajlaHatirlat, odemeLinkiOlustur, onlineTahsilatVar, type HatirlatmaAyari } from "@/modules/tahsilat/servis";
import type { EklentiTanimi } from "../tipler";

export function hatirlatmaAyari(a: Record<string, unknown>): HatirlatmaAyari {
  return {
    gecikmeGun: Number(a.gecikmeGun ?? 3),
    tekrarGun: Math.max(1, Number(a.tekrarGun ?? 7)),
    altLimitKurus: Number(a.altLimit ?? 100) * 100,
    mesaj: a.mesaj !== false,
    odemeLinki: a.odemeLinki !== false,
  };
}

export const tahsilatHatirlatmaEklentisi: EklentiTanimi = {
  kod: "tahsilat_hatirlatma",
  ad: "Tahsilat Hatırlatma",
  aciklama: "Vadesi geçen alacaklar için müşterilere e-posta, SMS ya da WhatsApp ile ödeme bağlantılı hatırlatma.",
  kategori: "finans",
  surum: "2.0.0",
  yazar: "SwipeVerse",
  ayarAlanlari: [
    { ad: "gecikmeGun", etiket: "Vadeden kaç gün sonra hatırlatılsın?", tip: "sayi", varsayilan: 3 },
    { ad: "tekrarGun", etiket: "Kaç günde bir tekrar edilsin?", tip: "sayi", varsayilan: 7 },
    { ad: "altLimit", etiket: "En az bakiye (TL)", tip: "sayi", varsayilan: 100 },
    { ad: "mesaj", etiket: "SMS/WhatsApp bağlıysa telefona da gönder", tip: "onay", varsayilan: true },
    { ad: "odemeLinki", etiket: "iyzico bağlıysa kartla ödeme bağlantısı ekle", tip: "onay", varsayilan: true },
  ],
  menu: [{ etiket: "Online tahsilat (iyzico)", yol: "/eklentiler/baglanti/iyzico" }],
  gunluk: async (b) => {
    const ayar = hatirlatmaAyari(b.ayarlar);
    const odemeAcik = ayar.odemeLinki && (await onlineTahsilatVar(b.tx));

    for (const c of await hatirlatmaAdaylari(b.tx, ayar)) {
      if (!c.eposta) continue;
      // Son "tekrar" gün içinde bu adrese hatırlatma gitmiş mi?
      const [son] = await b.tx
        .select({ n: sql<number>`count(*)::int` })
        .from(epostaKuyrugu)
        .where(
          and(
            eq(epostaKuyrugu.sablon, "tahsilat_hatirlatma"),
            eq(epostaKuyrugu.alici, c.eposta),
            gte(epostaKuyrugu.createdAt, sql`now() - make_interval(days => ${ayar.tekrarGun})`),
          ),
        );
      if ((son?.n ?? 0) > 0) continue;
      const link = odemeAcik ? await odemeLinkiOlustur(b.tx, { firmaId: b.firmaId, kullaniciId: b.kullaniciId, cariId: c.cariId, tutarKurus: c.gecmis, aciklama: "Vadesi geçmiş bakiye" }) : null;

      await epostaKuyrugaEkle(b.tx, {
        firmaId: b.firmaId,
        alici: c.eposta,
        sablon: "tahsilat_hatirlatma",
        veri: { cari: c.unvan, tutar: tl(c.gecmis), vade: tarihYazi(c.enEskiVade), odeme_satiri: link ? `Kartla güvenle ödemek için: ${link.url}` : "" },
      });
    }
    await mesajlaHatirlat(b.tx, { firmaId: b.firmaId, kullaniciId: b.kullaniciId, ayar });
  },
};
