import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { stokHareketleri, urunler } from "@/db/schema";
import { miktarYazi } from "@/lib/para";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import type { EklentiTanimi } from "../tipler";
import { bildirimGonder, yoneticiler } from "../ortak";

/**
 * Bir stok hareketi sonrası, ürünün TOPLAM stoğu kritik seviyenin altına
 * İLK KEZ düştüğünde (önceki bakiye ≥ kritik) uyarır; her harekette tekrar etmez.
 */
export const kritikStokEklentisi: EklentiTanimi = {
  kod: "kritik_stok",
  ad: "Kritik Stok Uyarısı",
  aciklama: "Stok kritik seviyenin altına düştüğünde e-posta ve bildirim gönderir.",
  kategori: "stok",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  ayarAlanlari: [{ ad: "eposta", etiket: "Yöneticilere e-posta da gönder", tip: "onay", varsayilan: true }],
  olaylar: {
    "stok.hareket": async (b, v) => {
      if (v.urunIdleri.length === 0) return;
      // Bu transaction'da eklenen son hareketler hariç önceki bakiye ve güncel bakiye
      const satirlar = await b.tx
        .select({
          id: urunler.id,
          ad: urunler.ad,
          stokKodu: urunler.stokKodu,
          kritik: urunler.kritikStok,
          bakiye: sql<string>`coalesce(sum(${stokHareketleri.miktar}), 0)`,
          oncekiBakiye: sql<string>`coalesce(sum(${stokHareketleri.miktar}) filter (where ${stokHareketleri.createdAt} < now()), 0)`,
        })
        .from(urunler)
        .leftJoin(stokHareketleri, eq(stokHareketleri.urunId, urunler.id))
        .where(and(inArray(urunler.id, v.urunIdleri), isNull(urunler.deletedAt), sql`${urunler.kritikStok} > 0`))
        .groupBy(urunler.id);

      const dusenler = satirlar.filter(
        (s) => Number(s.bakiye) < Number(s.kritik) && Number(s.oncekiBakiye) >= Number(s.kritik),
      );
      if (dusenler.length === 0) return;
      const alicilar = b.ayarlar.eposta === false ? [] : await yoneticiler(b.tx, b.firmaId);
      for (const u of dusenler) {
        await bildirimGonder(b.tx, b.firmaId, {
          baslik: "Kritik stok",
          mesaj: `${u.ad}: ${miktarYazi(u.bakiye)} (kritik ${miktarYazi(u.kritik)})`,
          baglanti: `/urunler/${u.id}`,
        });
        for (const a of alicilar) {
          await epostaKuyrugaEkle(b.tx, {
            firmaId: b.firmaId,
            alici: a.eposta,
            sablon: "kritik_stok",
            veri: {
              urun_adi: u.ad,
              stok_kodu: u.stokKodu,
              miktar: miktarYazi(u.bakiye),
              kritik: miktarYazi(u.kritik),
              baglanti: b.adres(`/urunler/${u.id}`),
            },
          });
        }
      }
    },
  },
};
