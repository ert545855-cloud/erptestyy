import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { disAdresDogrula } from "@/lib/dis-adres";
import { jsonIstek, KanalHatasi, parcala, sayi, tlKurus, type Kanal, type Kimlik, type OrtakSiparis, type UrunAdayi } from "../kanal";

/**
 * SwipeUp Store (kendi sosyal uygulamamız): işletme mağaza API'si. Kimlik: SwipeUp → Store bakiyem → Mağaza anahtarı.
 * Ürünler ERP'den yayınlanır (fotoğraf SwipeUp'a yüklenir), stok ve fiyat ERP'den gider, ödemesi alınan siparişler gelir.
 */
const kok = () => env().SWIPEUP_URL.replace(/\/$/, "") + "/api/magaza/v1";
const basliklar = (k: Kimlik) => ({ "X-Magaza-Anahtari": k.anahtar! });

type SuUrun = { id: string; sku: string | null; baslik: string; fiyat: number; stok: number | null; durum: string; fotograflar: string[] };
type SuSiparis = {
  id: string;
  kod: string;
  urunId: string;
  sku: string | null;
  baslik: string;
  fiyat: number;
  kargoUcreti: number;
  tutar: number;
  durum: string;
  durumMetni: string;
  alinir: boolean;
  tarih: number;
  guncelleme: number;
  alici: { ad: string; telefon: string; adres: string } | null;
};

export function swipeupSiparisi(s: SuSiparis): OrtakSiparis {
  return {
    uzakId: s.id,
    no: s.kod,
    durum: s.durum,
    alinir: s.alinir,
    tarih: new Date(s.tarih),
    guncelleme: new Date(s.guncelleme),
    toplamTl: sayi(s.tutar),
    vergiDahil: true,
    musteri: { ad: s.alici?.ad ?? "", telefon: s.alici?.telefon ?? null, adres: s.alici?.adres ?? null },
    satirlar: [{ uzakUrunId: s.urunId, uzakVaryasyonId: "", sku: s.sku, ad: s.baslik, miktar: 1, toplamTl: sayi(s.fiyat) }],
    ekSatirlar: s.kargoUcreti > 0 ? [{ ad: "Kargo", toplamTl: sayi(s.kargoUcreti) }] : [],
    not: `SwipeUp Store · ${s.durumMetni}`,
  };
}

/** ERP ürününü SwipeUp'ta yayınlar (fotoğrafı yükleyip sku ile oluşturur/günceller). Döndürür: SwipeUp ürün kimliği */
export async function swipeupYayinla(
  k: Kimlik,
  u: { stokKodu: string; ad: string; aciklama: string | null; fiyatKurus: number; stok: number; gorselUrl: string | null; kategori?: string },
  ilkKez: boolean,
): Promise<string> {
  const fotograflar: string[] = [];
  if (u.gorselUrl && ilkKez) {
    await disAdresDogrula(u.gorselUrl, { yalnizHttps: true });
    const kontrol = new AbortController();
    const z = setTimeout(() => kontrol.abort(), 20_000);
    try {
      const r = await fetch(u.gorselUrl, { redirect: "error", signal: kontrol.signal });
      const tur = r.headers.get("content-type") ?? "";
      if (!r.ok || !tur.startsWith("image/")) throw new KanalHatasi(`${u.stokKodu}: ürün fotoğrafı indirilemedi.`);
      const bayt = Buffer.from(await r.arrayBuffer());
      if (bayt.length > 8 * 1024 * 1024) throw new KanalHatasi(`${u.stokKodu}: fotoğraf 8 MB'tan büyük.`);
      const y = await fetch(`${kok()}/medya`, { method: "POST", headers: { ...basliklar(k), "Content-Type": tur }, body: new Uint8Array(bayt), redirect: "error" });
      const v = (await y.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!y.ok || !v.url) throw new KanalHatasi(`${u.stokKodu}: ${v.error ?? "fotoğraf yüklenemedi"}`);
      fotograflar.push(v.url);
    } finally {
      clearTimeout(z);
    }
  }
  const { veri } = await jsonIstek<SuUrun>("SwipeUp", `${kok()}/urunler/${encodeURIComponent(u.stokKodu)}`, {
    method: "PUT",
    headers: basliklar(k),
    govde: { baslik: u.ad, aciklama: u.aciklama ?? "", fiyat: u.fiyatKurus / 100, stok: Math.max(0, Math.floor(u.stok)), kategori: u.kategori ?? "diger", fotograflar, kargoOdeyen: "satici" },
  });
  return veri.id;
}

export const swipeupKanali: Kanal = {
  platform: "swipeup",
  ad: "SwipeUp Store",
  aciklama: "Ürünlerinizi SwipeUp uygulamasının Store bölümünde satın: stok ve fiyat ERP'den, siparişler ERP'ye.",
  yardim: [
    "SwipeUp uygulamasında Store → Bakiyem → İşletme mağazası → \"Mağaza anahtarı üret\"e dokunun.",
    "Görünen sum_… anahtarını buraya yapıştırın (bir kez gösterilir).",
    "Bağlandıktan sonra \"ERP ürünlerini SwipeUp'ta yayınla\" ile fotoğraflı ürünleriniz listelenir.",
  ],
  kimlikAlanlari: [{ ad: "anahtar", etiket: "Mağaza anahtarı", tip: "gizli", ipucu: "sum_…" }],
  kimlikSemasi: z.object({ anahtar: z.string().trim().regex(/^sum_[A-Za-z0-9_-]{40}$/, "Anahtar sum_ ile başlar (44 karakter).") }),
  fiyatGonderir: true,
  siteAdresi: () => env().SWIPEUP_URL,

  async baglantiTesti(k) {
    const { veri } = await jsonIstek<{ kullanici: string; ad: string; aktifUrun: number }>("SwipeUp", `${kok()}/hesap`, { headers: basliklar(k) });
    return { bilgi: `@${veri.kullanici} · ${veri.aktifUrun} aktif ürün`, ayarlar: { kullanici: veri.kullanici } };
  },

  async *urunSayfalari(k) {
    for (let sayfa = 1; sayfa <= 50; sayfa++) {
      const { veri } = await jsonIstek<{ toplam: number; urunler: SuUrun[] }>("SwipeUp", `${kok()}/urunler?sayfa=${sayfa}`, { headers: basliklar(k) });
      const adaylar: UrunAdayi[] = veri.urunler.map((u) => ({
        uzakUrunId: u.id,
        uzakVaryasyonId: "",
        sku: u.sku ?? "",
        ad: u.baslik,
        fiyatKurus: tlKurus(u.fiyat),
        stok: u.stok,
      }));
      yield adaylar;
      if (sayfa * 100 >= veri.toplam) break;
    }
  },

  async stokFiyatGonder(k, _a, degisimler) {
    for (const p of parcala(degisimler.filter((d) => d.sku), 1000)) {
      await jsonIstek("SwipeUp", `${kok()}/stok`, {
        method: "POST",
        headers: basliklar(k),
        govde: { kalemler: p.map((d) => ({ sku: d.sku, ...(d.stok !== undefined ? { stok: d.stok } : {}), ...(d.fiyatKurus !== undefined ? { fiyat: d.fiyatKurus / 100 } : {}) })) },
      });
    }
  },

  async *siparisSayfalari(k, _a, baslangic) {
    let sonra = baslangic.getTime();
    for (let i = 0; i < 20; i++) {
      const { veri } = await jsonIstek<{ siparisler: SuSiparis[] }>("SwipeUp", `${kok()}/siparisler?sonra=${sonra}`, { headers: basliklar(k) });
      yield veri.siparisler.map(swipeupSiparisi);
      if (veri.siparisler.length < 200) break;
      sonra = veri.siparisler.at(-1)!.guncelleme;
    }
  },
};
