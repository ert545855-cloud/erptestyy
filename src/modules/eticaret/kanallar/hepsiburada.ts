import "server-only";
import { z } from "zod";
import { sade } from "@/lib/iller";
import { agactaAra } from "../listeleme";
import { basicAuth, bekle, jsonIstek, KanalHatasi, parcala, pencereler, sayi, tlKurus, type Kanal, type Kimlik, type OrtakSiparis, type UrunAdayi } from "../kanal";

/**
 * Hepsiburada Pazaryeri. Listeleme: listing-external (yol küçük harf "merchantid"), siparişler: oms-external.
 * Kimlik: Basic (kullanıcı adı : şifre) + Hepsiburada'da tanımlı User-Agent.
 */
const LISTELEME = "https://listing-external.hepsiburada.com";
const SIPARIS = "https://oms-external.hepsiburada.com";
const URUN = "https://mpop.hepsiburada.com";

function istek<T>(k: Kimlik, url: string, init: { method?: string; govde?: unknown } = {}) {
  return jsonIstek<T>("Hepsiburada", url, {
    ...init,
    headers: { Authorization: basicAuth(k.kullanici || k.merchantId!, k.sifre!), "User-Agent": k.userAgent! },
  });
}

type HbListeleme = { hepsiburadaSku: string; merchantSku: string; availableStock?: number; price?: number; productName?: string };
type HbKalem = {
  id?: string;
  orderId?: string;
  orderNumber: string;
  orderDate: string;
  status?: string;
  sku?: string;
  hepsiburadaSku?: string;
  merchantSku?: string;
  merchantSKU?: string;
  productName?: string;
  name?: string;
  quantity: number;
  unitPrice?: { amount: number };
  totalPrice?: { amount: number };
  vatRate?: number;
  vat?: number;
  customerName?: string;
  customer?: { name?: string };
  invoice?: { turkishIdentityNumber?: string; taxNumber?: string; taxOffice?: string; address?: { name?: string; address?: string; city?: string; district?: string; email?: string; phoneNumber?: string } };
  shippingAddress?: { name?: string; address?: string; city?: string; district?: string; email?: string; phoneNumber?: string };
};

/** "2026-11-30 14:05" — Hepsiburada tarihleri İstanbul saatiyle ister */
const hbTarih = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 16).replace("T", " ");
const hbOku = (s: string) => (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? new Date(s) : new Date(`${s.replace(" ", "T")}+03:00`));

/** Sipariş kalemlerini (her satır ayrı kayıt gelir) sipariş numarasına göre toplar */
export function hepsiburadaSiparisleri(kalemler: HbKalem[]): OrtakSiparis[] {
  const gruplar = new Map<string, HbKalem[]>();
  for (const x of kalemler) gruplar.set(x.orderNumber, [...(gruplar.get(x.orderNumber) ?? []), x]);
  return [...gruplar.values()].map((liste) => {
    const ilk = liste[0]!;
    const f = ilk.invoice?.address ?? ilk.shippingAddress ?? {};
    const vergiNo = ilk.invoice?.taxNumber || ilk.invoice?.turkishIdentityNumber || null;
    const tarih = hbOku(ilk.orderDate);
    const satirlar = liste.map((l) => {
      const toplam = l.totalPrice?.amount ?? sayi(l.unitPrice?.amount) * l.quantity;
      return {
        uzakUrunId: l.hepsiburadaSku ?? l.sku ?? "",
        uzakVaryasyonId: "",
        sku: l.merchantSku ?? l.merchantSKU ?? null,
        ad: l.productName ?? l.name ?? l.merchantSku ?? l.merchantSKU ?? "Ürün",
        miktar: l.quantity,
        toplamTl: Math.round(sayi(toplam) * 100) / 100,
        kdvOrani: l.vatRate ?? l.vat ?? null,
      };
    });
    return {
      uzakId: ilk.orderNumber,
      no: ilk.orderNumber,
      durum: ilk.status ?? "Open",
      // Bu uç yalnız ödemesi tamamlanmış siparişleri döndürür
      alinir: true,
      tarih,
      guncelleme: tarih,
      toplamTl: satirlar.reduce((t, s) => t + s.toplamTl, 0),
      vergiDahil: true,
      musteri: {
        ad: f.name || ilk.customerName || ilk.customer?.name || "",
        eposta: f.email ?? null,
        telefon: f.phoneNumber ?? null,
        adres: f.address ?? null,
        il: f.city ?? null,
        ilce: f.district ?? null,
        vergiNo,
        vergiDairesi: ilk.invoice?.taxOffice ?? null,
      },
      satirlar,
      ekSatirlar: [],
    };
  });
}

export const hepsiburadaKanali: Kanal = {
  platform: "hepsiburada",
  ad: "Hepsiburada",
  aciklama: "Hepsiburada Pazaryeri mağazanız: listeleme stok/fiyat güncellemesi ve ödenmiş siparişler.",
  yardim: [
    "Hepsiburada Satıcı Merkezi → Hesabım → Entegrasyon Bilgileri'nden API kullanıcı adı ve şifresini alın.",
    "Merchant ID aynı sayfada yazar. User-Agent, Hepsiburada'nın size tanımladığı entegratör / geliştirici adıdır.",
    "Listelemeler satıcı stok koduyla (merchantSku) ERP stok koduna eşleşir.",
  ],
  kimlikAlanlari: [
    { ad: "merchantId", etiket: "Merchant ID", tip: "metin", acik: true, ipucu: "xxxxxxxx-xxxx-…" },
    { ad: "kullanici", etiket: "API kullanıcı adı", tip: "metin", acik: true, istegeBagli: true, ipucu: "Boşsa Merchant ID kullanılır" },
    { ad: "sifre", etiket: "API şifresi (servis anahtarı)", tip: "gizli" },
    { ad: "userAgent", etiket: "User-Agent (entegratör adı)", tip: "metin", acik: true },
  ],
  kimlikSemasi: z.object({
    merchantId: z.string().trim().regex(/^[0-9a-f-]{36}$/i, "Merchant ID 36 karakterlik kimliktir."),
    kullanici: z.string().trim().max(100).default(""),
    sifre: z.string().trim().min(6, "API şifresini girin").max(200),
    userAgent: z.string().trim().min(2, "User-Agent girin").max(100).regex(/^[\w .-]+$/, "User-Agent yalnız harf, rakam, boşluk, nokta ve tire içerebilir."),
  }),
  fiyatGonderir: true,
  siteAdresi: () => "https://merchant.hepsiburada.com",

  async baglantiTesti(k) {
    const { veri } = await istek<{ totalCount?: number }>(k, `${LISTELEME}/listings/merchantid/${k.merchantId}?offset=0&limit=1`);
    return { bilgi: `${veri.totalCount ?? 0} listeleme` };
  },

  async *urunSayfalari(k) {
    for (let offset = 0; offset < 50_000; offset += 100) {
      const { veri } = await istek<{ totalCount: number; listings: HbListeleme[] }>(k, `${LISTELEME}/listings/merchantid/${k.merchantId}?offset=${offset}&limit=100`);
      const adaylar: UrunAdayi[] = (veri.listings ?? [])
        .filter((l) => l.hepsiburadaSku)
        .map((l) => ({
          uzakUrunId: l.hepsiburadaSku,
          uzakVaryasyonId: "",
          sku: l.merchantSku ?? "",
          // Listeleme servisi ürün adı vermez; ad yoksa stok kodu kullanılır (ERP'de düzeltilebilir)
          ad: l.productName || `Hepsiburada ${l.merchantSku || l.hepsiburadaSku}`,
          fiyatKurus: tlKurus(l.price),
          stok: l.availableStock ?? null,
        }));
      yield adaylar;
      if (offset + 100 >= (veri.totalCount ?? 0)) break;
      await bekle(200);
    }
  },

  async stokFiyatGonder(k, _a, degisimler) {
    const stoklar = degisimler.filter((d) => d.stok !== undefined);
    const fiyatlar = degisimler.filter((d) => d.fiyatKurus !== undefined);
    for (const p of parcala(stoklar, 1000)) {
      await istek(k, `${LISTELEME}/listings/merchantid/${k.merchantId}/stock-uploads`, {
        method: "POST",
        govde: p.map((d) => ({ hepsiburadaSku: d.uzakUrunId, merchantSku: d.sku ?? "", availableStock: d.stok })),
      });
    }
    for (const p of parcala(fiyatlar, 1000)) {
      await istek(k, `${LISTELEME}/listings/merchantid/${k.merchantId}/price-uploads`, {
        method: "POST",
        govde: p.map((d) => ({ hepsiburadaSku: d.uzakUrunId, merchantSku: d.sku ?? "", price: d.fiyatKurus! / 100 })),
      });
    }
  },

  async *siparisSayfalari(k, _a, baslangic) {
    for (const [a, b] of pencereler(baslangic, 14)) {
      // Bir siparişin satırları sayfa sınırında bölünebilir: pencerenin tüm kalemleri toplanıp sonra gruplanır
      const kalemler: HbKalem[] = [];
      for (let offset = 0; offset < 10_000; offset += 100) {
        const q = new URLSearchParams({ offset: String(offset), limit: "100", begindate: hbTarih(a), enddate: hbTarih(b) });
        const { veri } = await istek<{ totalCount: number; items: HbKalem[] }>(k, `${SIPARIS}/orders/merchantId/${k.merchantId}?${q}`);
        kalemler.push(...(veri.items ?? []));
        if (offset + 100 >= (veri.totalCount ?? 0) || (veri.items ?? []).length === 0) break;
        await bekle(200);
      }
      yield hepsiburadaSiparisleri(kalemler);
    }
  },
  listeleme: {
    async kategoriAra(k, aranan) {
      return agactaAra("hepsiburada", async () => {
        const liste: { id: string; yol: string; arama: string }[] = [];
        for (let sayfa = 0; sayfa < 40; sayfa++) {
          const { veri } = await istek<{ data?: { categoryId: number; name: string; paths?: string[]; leaf?: boolean }[]; totalPages?: number; last?: boolean }>(
            k,
            `${URUN}/product/api/categories/get-all-categories?leaf=true&status=ACTIVE&available=true&page=${sayfa}&size=2000`,
          );
          for (const c of veri.data ?? []) {
            const yol = [...(c.paths ?? []).filter((p) => p !== c.name), c.name].join(" > ");
            liste.push({ id: String(c.categoryId), yol, arama: sade(yol.replace(/>/g, " ")) });
          }
          if (!veri.data?.length || veri.last || (veri.totalPages !== undefined && sayfa + 1 >= veri.totalPages)) break;
        }
        return liste;
      }, aranan);
    },
    async ozellikler(k, kategoriId) {
      type HbOzellik = { id: string; name: string; mandatory?: boolean; type?: string; multiValue?: boolean };
      const { veri } = await istek<{ data?: { baseAttributes?: HbOzellik[]; attributes?: HbOzellik[]; variantAttributes?: HbOzellik[] } }>(
        k,
        `${URUN}/product/api/categories/${encodeURIComponent(kategoriId)}/attributes`,
      );
      // Temel alanları (ad, açıklama, fiyat, stok, görsel, marka…) ERP kendisi doldurur
      const OTOMATIK = new Set(["merchantSku", "VaryantGroupID", "Barcode", "UrunAdi", "UrunAciklamasi", "Marka", "kg", "tax_vat_rate", "price", "stock", "Image1", "Image2", "Image3", "Image4", "Image5", "Video1"]);
      const donustur = (a: HbOzellik, varyant: boolean) => ({
        id: a.id,
        ad: a.name,
        zorunlu: !!a.mandatory,
        serbest: a.type !== "enum",
        coklu: !!a.multiValue,
        varyant,
      });
      return [
        ...(veri.data?.baseAttributes ?? []).filter((a) => !OTOMATIK.has(a.id)).map((a) => donustur(a, false)),
        ...(veri.data?.attributes ?? []).map((a) => donustur(a, false)),
        ...(veri.data?.variantAttributes ?? []).map((a) => donustur(a, true)),
      ];
    },
    async ozellikDegerleri(k, kategoriId, ozellikId) {
      const sonuc: { id: string; ad: string }[] = [];
      for (let sayfa = 0; sayfa < 20; sayfa++) {
        const { veri } = await istek<{ data?: { id?: string | number; value: string }[]; last?: boolean }>(
          k,
          `${URUN}/product/api/categories/${encodeURIComponent(kategoriId)}/attribute/${encodeURIComponent(ozellikId)}/values?page=${sayfa}&size=1000`,
        );
        // Hepsiburada değerleri metin olarak bekler
        sonuc.push(...(veri.data ?? []).map((d) => ({ id: d.value, ad: d.value })));
        if (!veri.data?.length || veri.last !== false) break;
      }
      return sonuc;
    },
    async gonder(k, girdiler) {
      const urunler = girdiler.map((g) => ({
        categoryId: Number(g.kategoriId),
        merchant: k.merchantId,
        attributes: {
          merchantSku: g.stokKodu,
          VaryantGroupID: g.anaKod,
          Barcode: g.barkod,
          UrunAdi: g.baslik.slice(0, 200),
          UrunAciklamasi: g.aciklama,
          Marka: g.markaAdi ?? "",
          GarantiSuresi: 24,
          kg: String(Math.max(1, Math.round(g.desi))),
          tax_vat_rate: String(g.kdvOrani),
          price: g.satisFiyatiTl.toFixed(2).replace(".", ","),
          stock: String(Math.max(0, Math.floor(g.stok))),
          ...Object.fromEntries(g.gorseller.slice(0, 5).map((u, i) => [`Image${i + 1}`, u])),
          ...Object.fromEntries(g.ozellikler.map((o) => [o.id, o.deger ?? o.degerId ?? ""])),
        },
      }));
      const form = new FormData();
      form.set("file", new Blob([JSON.stringify(urunler)], { type: "application/json" }), "urunler.json");
      let r: Response;
      try {
        r = await fetch(`${URUN}/product/api/products/import`, {
          method: "POST",
          headers: { Authorization: basicAuth(k.kullanici || k.merchantId!, k.sifre!), "User-Agent": k.userAgent!, Accept: "application/json" },
          body: form,
          redirect: "error",
          signal: AbortSignal.timeout(60_000),
        });
      } catch {
        throw new KanalHatasi("Hepsiburada ürün servisine bağlanılamadı.");
      }
      const v = (await r.json().catch(() => ({}))) as { success?: boolean; message?: string; data?: { trackingId?: string } };
      if (!r.ok || !v.data?.trackingId) throw new KanalHatasi(`Hepsiburada ürünleri almadı (${v.message ?? r.status}).`, r.status);
      return v.data.trackingId;
    },
    async durum(k, takipId) {
      const { veri } = await istek<{ data?: { merchantSku?: string; barcode?: string; productStatus?: string; validationResults?: { attributeName?: string; message?: string }[] }[] }>(
        k,
        `${URUN}/product/api/products/status/${encodeURIComponent(takipId)}`,
      );
      const satirlar = (veri.data ?? []).map((x) => {
        const hatalar = (x.validationResults ?? []).map((h) => [h.attributeName, h.message].filter(Boolean).join(": "));
        const durum = String(x.productStatus ?? "").toUpperCase();
        return {
          barkod: x.barcode ?? x.merchantSku ?? "",
          durum: (hatalar.length || /REJECT|FAIL|ERROR|HATA/.test(durum) ? "hata" : /WAIT|PENDING|BEKLE|PROCESS/.test(durum) || !durum ? "bekliyor" : "basarili") as "basarili" | "hata" | "bekliyor",
          hata: hatalar.join("; ").slice(0, 500) || null,
        };
      });
      return { bitti: satirlar.length > 0 && satirlar.every((x) => x.durum !== "bekliyor"), satirlar };
    },
  },
};
