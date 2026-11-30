import "server-only";
import { z } from "zod";
import { disAdresDogrula } from "@/lib/dis-adres";
import { htmlsiz, sayi, tlKurus, type Kanal, type Kimlik, type OrtakSiparis, type UrunAdayi } from "../kanal";
import { woo, type WooBaglanti, type WooSiparis, type WooUrun, type WooVaryasyon } from "./woo-istemci";

/** Bu Woo durumları ERP'ye alınır; diğerleri (bekleyen ödeme, iptal, başarısız) atlanır */
const ALINAN_DURUMLAR = new Set(["processing", "completed", "on-hold"]);

const b = (k: Kimlik): WooBaglanti => ({ siteUrl: k.siteUrl!, anahtar: k.anahtar!, gizli: k.gizli! });
const gmt = (s: string) => new Date(s.endsWith("Z") ? s : `${s}Z`);

/** WooCommerce siparişini ortak biçime çevirir (webhook da kullanır) */
export function wooSiparisi(s: WooSiparis): OrtakSiparis {
  const vergiVar = sayi(s.total_tax) > 0;
  const ad = [s.billing.first_name, s.billing.last_name].filter(Boolean).join(" ").trim();
  return {
    uzakId: String(s.id),
    no: s.number,
    durum: s.status,
    alinir: ALINAN_DURUMLAR.has(s.status),
    tarih: gmt(s.date_created_gmt),
    guncelleme: gmt(s.date_modified_gmt),
    toplamTl: sayi(s.total),
    // Woo vergiyi hesapladıysa satırlar KDV hariçtir; hesaplamadıysa (Türkiye'de yaygın) fiyatlar KDV dahildir
    vergiDahil: !vergiVar,
    musteri: {
      ad,
      firma: s.billing.company || null,
      eposta: s.billing.email || null,
      telefon: s.billing.phone || null,
      adres: [s.billing.address_1, s.billing.address_2, s.billing.postcode].filter(Boolean).join(" "),
      il: s.billing.city || null,
      ilce: s.billing.state || null,
    },
    teslimat: s.shipping?.address_1
      ? {
          ad: [s.shipping.first_name, s.shipping.last_name].filter(Boolean).join(" ").trim() || ad,
          telefon: s.shipping.phone || s.billing.phone || null,
          adres: [s.shipping.address_1, s.shipping.address_2].filter(Boolean).join(" "),
          // Türkiye kurulumlarında state il kodudur (TR34), city ilçedir
          il: s.shipping.state || s.shipping.city || null,
          ilce: s.shipping.state ? s.shipping.city || null : null,
          postaKodu: s.shipping.postcode || null,
        }
      : null,
    satirlar: s.line_items.map((l) => ({
      uzakUrunId: String(l.product_id),
      uzakVaryasyonId: l.variation_id ? String(l.variation_id) : "",
      sku: l.sku || null,
      ad: l.name,
      miktar: l.quantity,
      toplamTl: sayi(l.total),
      vergiTl: sayi(l.total_tax),
    })),
    ekSatirlar: [
      ...s.shipping_lines.map((x) => ({ ad: `Kargo: ${x.method_title}`, toplamTl: sayi(x.total), vergiTl: sayi(x.total_tax) })),
      ...s.fee_lines.map((x) => ({ ad: x.name, toplamTl: sayi(x.total), vergiTl: sayi(x.total_tax) })),
    ],
    not: [s.payment_method_title ? `Ödeme: ${s.payment_method_title}` : null, s.customer_note ? `Müşteri notu: ${s.customer_note}` : null].filter(Boolean).join(" · ") || null,
  };
}

export const wooCommerceKanali: Kanal = {
  platform: "woocommerce",
  ad: "WooCommerce",
  aciklama: "WordPress üzerindeki WooCommerce mağazanız. Webhook ile siparişler anında gelir.",
  yardim: [
    "WordPress yönetim panelinde WooCommerce → Ayarlar → Gelişmiş → REST API'ye girin.",
    "\"Anahtar ekle\"ye basın; açıklama \"ERP\", yetki Okuma/Yazma seçin.",
    "Oluşan ck_… ve cs_… anahtarlarını buraya yapıştırın.",
  ],
  kimlikAlanlari: [
    { ad: "siteUrl", etiket: "Mağaza adresi", tip: "metin", acik: true, ipucu: "https://magazam.com" },
    { ad: "anahtar", etiket: "Tüketici anahtarı (Consumer key)", tip: "metin", ipucu: "ck_…" },
    { ad: "gizli", etiket: "Tüketici gizli anahtarı (Consumer secret)", tip: "gizli", ipucu: "cs_…" },
  ],
  kimlikSemasi: z.object({
    siteUrl: z
      .string()
      .trim()
      .min(4, "Mağaza adresini girin")
      .max(300)
      .transform((v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`).replace(/\/+$/, "")),
    anahtar: z.string().trim().regex(/^ck_[a-f0-9]{20,64}$/i, "Tüketici anahtarı ck_ ile başlamalı."),
    gizli: z.string().trim().regex(/^cs_[a-f0-9]{20,64}$/i, "Tüketici gizli anahtarı cs_ ile başlamalı."),
  }),
  fiyatGonderir: true,
  webhook: true,
  siteAdresi: (k) => k.siteUrl ?? "",

  async baglantiTesti(k) {
    await disAdresDogrula(k.siteUrl!, { yalnizHttps: true });
    const { toplamSayfa } = await woo<WooUrun[]>(b(k), "GET", "products", { sorgu: { per_page: 1, status: "any" } });
    const para = await woo<{ value?: string }>(b(k), "GET", "settings/general/woocommerce_currency")
      .then((r) => r.veri.value ?? null)
      .catch(() => null);
    return { bilgi: `yaklaşık ${toplamSayfa} ürün${para ? ` · para birimi ${para}` : ""}` };
  },

  async *urunSayfalari(k) {
    for (let sayfa = 1; sayfa <= 50; sayfa++) {
      const { veri: liste, toplamSayfa } = await woo<WooUrun[]>(b(k), "GET", "products", { sorgu: { per_page: 100, page: sayfa, status: "publish", orderby: "id", order: "asc" } });
      const adaylar: UrunAdayi[] = [];
      for (const p of liste) {
        if (p.type === "variable") {
          const { veri: vars } = await woo<WooVaryasyon[]>(b(k), "GET", `products/${p.id}/variations`, { sorgu: { per_page: 100 } });
          for (const v of vars) {
            adaylar.push({
              uzakUrunId: String(p.id),
              uzakVaryasyonId: String(v.id),
              sku: v.sku || "",
              ad: `${htmlsiz(p.name)} - ${v.attributes.map((a) => a.option).join(" / ")}`.slice(0, 200),
              fiyatKurus: tlKurus(v.price || v.regular_price),
              stok: v.manage_stock === true ? v.stock_quantity : null,
              gorsel: v.image?.src ?? p.images?.[0]?.src ?? null,
            });
          }
        } else if (p.type === "simple") {
          adaylar.push({
            uzakUrunId: String(p.id),
            uzakVaryasyonId: "",
            sku: p.sku || "",
            ad: htmlsiz(p.name).slice(0, 200),
            fiyatKurus: tlKurus(p.price || p.regular_price),
            stok: p.manage_stock ? p.stock_quantity : null,
            gorsel: p.images?.[0]?.src ?? null,
          });
        } // gruplu / harici ürünlerin stoğu yok: atlanır
      }
      yield adaylar;
      if (sayfa >= toplamSayfa) break;
    }
  },

  async stokFiyatGonder(k, _ayarlar, degisimler) {
    const govde = (d: (typeof degisimler)[number], id: string) => ({
      id: Number(id),
      ...(d.stok !== undefined ? { manage_stock: true, stock_quantity: d.stok } : {}),
      ...(d.fiyatKurus !== undefined ? { regular_price: (d.fiyatKurus / 100).toFixed(2) } : {}),
    });
    // Basit ürünler tek toplu istekte, varyasyonlar üst ürün başına (Woo sınırı istek başına 100)
    const basit = degisimler.filter((d) => !d.uzakVaryasyonId);
    for (let i = 0; i < basit.length; i += 100) {
      await woo(b(k), "POST", "products/batch", { govde: { update: basit.slice(i, i + 100).map((d) => govde(d, d.uzakUrunId)) } });
    }
    const ustler = new Map<string, typeof degisimler>();
    for (const d of degisimler.filter((x) => x.uzakVaryasyonId)) ustler.set(d.uzakUrunId, [...(ustler.get(d.uzakUrunId) ?? []), d]);
    for (const [ust, liste] of ustler) {
      for (let i = 0; i < liste.length; i += 100) {
        await woo(b(k), "POST", `products/${ust}/variations/batch`, { govde: { update: liste.slice(i, i + 100).map((d) => govde(d, d.uzakVaryasyonId)) } });
      }
    }
  },

  async *siparisSayfalari(k, _ayarlar, baslangic) {
    const after = baslangic.toISOString().slice(0, 19);
    for (let sayfa = 1; sayfa <= 20; sayfa++) {
      const { veri, toplamSayfa } = await woo<WooSiparis[]>(b(k), "GET", "orders", {
        sorgu: { per_page: 50, page: sayfa, modified_after: after, orderby: "modified", order: "asc", dates_are_gmt: "true" },
      });
      yield veri.map(wooSiparisi);
      if (sayfa >= toplamSayfa) break;
    }
  },
};
