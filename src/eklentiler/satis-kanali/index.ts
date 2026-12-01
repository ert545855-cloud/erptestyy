import { kiraciIslemi } from "@/db";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import { eq, sql } from "drizzle-orm";
import { eticaretMagazalari } from "@/db/schema";
import { listelemeDurumlariniYenile } from "@/modules/eticaret/listeleme-servis";
import { degisenUrunler, hakedisleriAl, hataYaz, kimlikSakla, magazaGetir, siparisleriAl, stokGonder, type Vt } from "@/modules/eticaret/cekirdek";
import type { Kanal } from "@/modules/eticaret/kanal";
import { KANALLAR } from "@/modules/eticaret/kanallar";
import type { EklentiTanimi } from "../tipler";
import { bildirimGonder, yoneticiler } from "../ortak";

/**
 * Satış kanalı eklentisi (her pazaryeri / e-ticaret altyapısı için bir tane; kod = platform).
 *  - 5 dakikada bir: yeni/değişen siparişleri alır, stoğu/fiyatı değişen ürünleri kanala gönderir
 *  - stok hareketi olur olmaz (işlem tamamlandıktan sonra) ilgili ürünlerin stoğu kanala gönderilir
 * Ayarlar ve bağlantı: E-ticaret → <kanal> sayfası.
 */
export function kanalEklentisi(kanal: Kanal): EklentiTanimi {
  const sayfa = `/eklentiler/kanal/${kanal.platform}`;
  return {
    kod: kanal.platform,
    ad: kanal.ad,
    aciklama: kanal.aciklama,
    kategori: "entegrasyon",
    surum: "1.0.0",
    yazar: "SwipeVerse",
    menu: [{ etiket: kanal.ad, yol: sayfa }],

    sonrakiOlaylar: {
      "stok.hareket": async (b, v) => {
        if (v.urunIdleri.length === 0) return;
        const vt: Vt = (fn) => kiraciIslemi({ firmaId: b.firmaId, kullaniciId: null }, fn);
        const m = await vt((tx) => magazaGetir(tx, kanal.platform));
        if (!m?.aktif || !m.stokGonder) return;
        await stokGonder(vt, m, kanal, v.urunIdleri).catch((e: Error) => hataYaz(vt, m.id, `Stok gönderilemedi: ${e.message}`));
        await kimlikSakla(vt, m).catch(() => undefined);
      },
    },

    periyodik: async (b) => {
      const m = await b.vt((tx) => magazaGetir(tx, kanal.platform));
      if (!m?.aktif) return;
      const hatalar: string[] = [];
      let yeniSiparis = 0;
      if (m.siparisAl) {
        try {
          const r = await siparisleriAl(b.vt, m, kanal);
          yeniSiparis = r.alinan;
          if (r.hatali) hatalar.push(`${r.hatali} sipariş aktarılamadı (${kanal.ad} sayfasında ayrıntı var)`);
        } catch (e) {
          hatalar.push(`Siparişler alınamadı: ${(e as Error).message}`);
        }
      }
      if (m.stokGonder || m.fiyatGonder) {
        try {
          const urunIdleri = await b.vt((tx) => degisenUrunler(tx, m));
          if (urunIdleri.length) await stokGonder(b.vt, m, kanal, urunIdleri);
        } catch (e) {
          hatalar.push(`Stok/fiyat gönderilemedi: ${(e as Error).message}`);
        }
      }
      // Gerçek hakediş kayıtları (komisyon, ödeme tarihi) 6 saatte bir çekilir
      const son = Number(m.ayarlar.sonHakedisAt ?? 0);
      if (kanal.hakedisler && Date.now() - son > 6 * 3600_000) {
        try {
          await hakedisleriAl(b.vt, m, kanal);
          await b.vt((tx) =>
            tx
              .update(eticaretMagazalari)
              .set({ ayarlar: sql`${eticaretMagazalari.ayarlar} || ${JSON.stringify({ sonHakedisAt: Date.now() })}::jsonb` })
              .where(eq(eticaretMagazalari.id, m.id)),
          );
        } catch (e) {
          hatalar.push(`Hakedişler alınamadı: ${(e as Error).message}`);
        }
      }
      // Pazaryerine gönderilen yeni ürünlerin onay durumu
      if (kanal.listeleme) {
        try {
          await listelemeDurumlariniYenile(b.vt, m, kanal);
        } catch (e) {
          hatalar.push(`Ürün gönderim durumu alınamadı: ${(e as Error).message}`);
        }
      }
      await kimlikSakla(b.vt, m).catch(() => undefined);
      const hata = hatalar.join(" · ") || null;
      // Hata ilk kez ortaya çıktığında haber ver (her 5 dakikada bir değil)
      if (hata && !m.sonHata) {
        await b.vt(async (tx) => {
          await bildirimGonder(tx, b.firmaId, { baslik: `${kanal.ad} senkronu hata verdi`, mesaj: hata, baglanti: sayfa });
          for (const a of await yoneticiler(tx, b.firmaId)) {
            await epostaKuyrugaEkle(tx, {
              firmaId: b.firmaId,
              alici: a.eposta,
              sablon: "entegrasyon_uyari",
              veri: { baslik: `${m.ad}: senkron hatası`, mesaj: hata, baglanti: b.adres(sayfa) },
            });
          }
        });
      }
      if (hata !== m.sonHata) await hataYaz(b.vt, m.id, hata);
      if (yeniSiparis > 0) {
        await b.vt((tx) =>
          bildirimGonder(tx, b.firmaId, { baslik: `${yeniSiparis} yeni ${kanal.ad} siparişi`, mesaj: `${m.ad} kanalından ${yeniSiparis} sipariş alındı.`, baglanti: sayfa }),
        );
      }
    },
  };
}

export const kanalEklentileri = KANALLAR.map(kanalEklentisi);
