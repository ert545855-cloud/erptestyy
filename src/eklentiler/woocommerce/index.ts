import { kiraciIslemi } from "@/db";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import { degisenUrunler, hataYaz, magazaGetir, siparisleriAl, stokGonder, type Vt } from "@/modules/woocommerce/servis";
import type { EklentiTanimi } from "../tipler";
import { bildirimGonder, yoneticiler } from "../ortak";

/**
 * WooCommerce e-ticaret entegrasyonu.
 *  - 5 dakikada bir: yeni/değişen siparişleri alır, stoğu/fiyatı değişen ürünleri mağazaya gönderir
 *  - stok hareketi olur olmaz (işlem tamamlandıktan sonra) ilgili ürünlerin stoğu mağazaya gönderilir
 *  - mağaza webhook'u ile siparişler anında gelir (/api/eticaret/woocommerce/<mağaza>)
 * Ayarlar ve bağlantı: Eklentiler → WooCommerce sayfası.
 */
export const wooCommerceEklentisi: EklentiTanimi = {
  kod: "woocommerce",
  ad: "WooCommerce E-ticaret",
  aciklama: "WooCommerce mağazanızla ürün, stok, fiyat ve sipariş senkronu.",
  kategori: "entegrasyon",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  menu: [{ etiket: "E-ticaret", yol: "/eklentiler/woocommerce" }],

  sonrakiOlaylar: {
    "stok.hareket": async (b, v) => {
      const vt: Vt = (fn) => kiraciIslemi({ firmaId: b.firmaId, kullaniciId: null }, fn);
      const m = await vt((tx) => magazaGetir(tx));
      if (!m?.aktif || !m.stokGonder || v.urunIdleri.length === 0) return;
      await stokGonder(vt, m, v.urunIdleri).catch((e: Error) => hataYaz(vt, m.id, `Stok gönderilemedi: ${e.message}`));
    },
  },

  periyodik: async (b) => {
    const m = await b.vt((tx) => magazaGetir(tx));
    if (!m?.aktif) return;
    const hatalar: string[] = [];
    let yeniSiparis = 0;
    if (m.siparisAl) {
      try {
        const r = await siparisleriAl(b.vt, m);
        yeniSiparis = r.alinan;
        if (r.hatali) hatalar.push(`${r.hatali} sipariş aktarılamadı (E-ticaret sayfasında ayrıntı var)`);
      } catch (e) {
        hatalar.push(`Siparişler alınamadı: ${(e as Error).message}`);
      }
    }
    if (m.stokGonder || m.fiyatGonder) {
      try {
        const urunIdleri = await b.vt((tx) => degisenUrunler(tx, m));
        if (urunIdleri.length) await stokGonder(b.vt, m, urunIdleri);
      } catch (e) {
        hatalar.push(`Stok/fiyat gönderilemedi: ${(e as Error).message}`);
      }
    }
    const hata = hatalar.join(" · ") || null;
    // Hata ilk kez ortaya çıktığında haber ver (her 5 dakikada bir değil)
    if (hata && !m.sonHata) {
      await b.vt(async (tx) => {
        await bildirimGonder(tx, b.firmaId, { baslik: "E-ticaret senkronu hata verdi", mesaj: hata, baglanti: "/eklentiler/woocommerce" });
        for (const a of await yoneticiler(tx, b.firmaId)) {
          await epostaKuyrugaEkle(tx, {
            firmaId: b.firmaId,
            alici: a.eposta,
            sablon: "entegrasyon_uyari",
            veri: { baslik: `${m.ad}: senkron hatası`, mesaj: hata, baglanti: b.adres("/eklentiler/woocommerce") },
          });
        }
      });
    }
    if (hata !== m.sonHata) await hataYaz(b.vt, m.id, hata);
    if (yeniSiparis > 0) {
      await b.vt((tx) =>
        bildirimGonder(tx, b.firmaId, { baslik: `${yeniSiparis} yeni web siparişi`, mesaj: `${m.ad} mağazasından ${yeniSiparis} sipariş alındı.`, baglanti: "/eklentiler/woocommerce" }),
      );
    }
  },
};
