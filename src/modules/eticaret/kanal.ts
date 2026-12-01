import "server-only";
import type { z } from "zod";
import type { Listeleyici } from "./listeleme";

/**
 * SATIŞ KANALI SÖZLEŞMESİ
 * Her pazaryeri / e-ticaret altyapısı (WooCommerce, Trendyol, Hepsiburada, N11, Shopify…) bu arayüzü uygular.
 * Ortak çekirdek (cekirdek.ts) ürün eşleştirme, stok/fiyat gönderimi ve sipariş → ERP belgesi işini kanaldan
 * bağımsız yapar; kanal yalnız kendi API'sinin dilini konuşur.
 */

export type Kimlik = Record<string, string>;
export type KanalAyarlari = Record<string, unknown>;

export type KimlikAlani = {
  ad: string;
  etiket: string;
  tip: "metin" | "gizli";
  ipucu?: string;
  /** Gizli olmayan tanımlayıcı: kayıtlı değer formda gösterilir. Diğerleri boş bırakılırsa eski değer korunur. */
  acik?: boolean;
  /** Boş bırakılabilir */
  istegeBagli?: boolean;
};

/** Kanaldaki bir satılabilir kalem (ürün ya da varyasyon) */
export type UrunAdayi = {
  uzakUrunId: string;
  /** Varyasyon kimliği; varyasyonsuz üründe boş metin */
  uzakVaryasyonId: string;
  sku: string;
  barkod?: string | null;
  ad: string;
  /** KDV dahil satış fiyatı (kuruş) */
  fiyatKurus: number;
  stok: number | null;
  kdvOrani?: number | null;
  gorsel?: string | null;
  /** Kanala özel ek kimlik (stok kalemi, barkod…) — eşleşmeye yazılır, gönderimde geri verilir */
  uzakEk?: string | null;
};

export type StokDegisimi = {
  uzakUrunId: string;
  uzakVaryasyonId: string;
  sku: string | null;
  uzakEk: string | null;
  /** Tam sayı, 0 ve üstü */
  stok?: number;
  /** KDV dahil satış fiyatı (kuruş) */
  fiyatKurus?: number;
};

export type OrtakSatir = {
  uzakUrunId: string;
  uzakVaryasyonId: string;
  sku?: string | null;
  barkod?: string | null;
  ad: string;
  miktar: number;
  /** Satır toplamı (indirimler düşülmüş). vergiDahil ise KDV dahil, değilse KDV hariç */
  toplamTl: number;
  /** vergiDahil değilse satırın KDV tutarı */
  vergiTl?: number;
  /** Biliniyorsa KDV oranı (%) */
  kdvOrani?: number | null;
};

export type OrtakSiparis = {
  uzakId: string;
  no: string;
  durum: string;
  /** ERP'ye alınacak mı (ödenmiş, iptal değil) */
  alinir: boolean;
  tarih: Date;
  guncelleme: Date;
  toplamTl: number;
  /** Satır tutarları KDV dahil mi */
  vergiDahil: boolean;
  musteri: {
    ad: string;
    firma?: string | null;
    eposta?: string | null;
    telefon?: string | null;
    adres?: string | null;
    il?: string | null;
    ilce?: string | null;
    vergiNo?: string | null;
    vergiDairesi?: string | null;
  };
  /** Teslimat (kargo) adresi; verilmezse müşteri bilgisi kullanılır */
  teslimat?: { ad: string; telefon?: string | null; adres: string; il?: string | null; ilce?: string | null; postaKodu?: string | null } | null;
  satirlar: OrtakSatir[];
  /** Kargo, hizmet bedeli gibi ürünsüz satırlar */
  ekSatirlar: { ad: string; toplamTl: number; vergiTl?: number; kdvOrani?: number | null }[];
  not?: string | null;
};

export interface Kanal {
  platform: string;
  ad: string;
  /** Kısa tanıtım ve kimliğin nereden alınacağı */
  aciklama: string;
  yardim: string[];
  kimlikAlanlari: KimlikAlani[];
  kimlikSemasi: z.ZodType<Kimlik>;
  /** Formdan gelen yeni kimliğe, eski kimlikten korunacak alanları (ör. OAuth belirteçleri) ekler */
  kimlikBirlestir?(yeni: Kimlik, eski: Kimlik): Kimlik;
  /** Fiyat gönderimi destekleniyor mu */
  fiyatGonderir: boolean;
  /** Anında sipariş için webhook adresi gösterilsin mi */
  webhook?: boolean;
  /** Mağazanın görüntülenecek adresi */
  siteAdresi(k: Kimlik): string;
  /** Bağlantıyı dener. Kalıcı ayar (ör. Shopify konum kimliği) döndürebilir. */
  baglantiTesti(k: Kimlik, ayarlar: KanalAyarlari): Promise<{ bilgi: string; ayarlar?: KanalAyarlari }>;
  /** Ürünleri sayfa sayfa verir */
  urunSayfalari(k: Kimlik, ayarlar: KanalAyarlari): AsyncGenerator<UrunAdayi[]>;
  /** Değişen stok/fiyatları kanala yazar */
  stokFiyatGonder(k: Kimlik, ayarlar: KanalAyarlari, degisimler: StokDegisimi[]): Promise<void>;
  /** Verilen tarihten sonra değişen siparişleri sayfa sayfa verir */
  /** Kanalın gerçek hakediş kayıtları (komisyon, satıcıya ödenecek tutar, ödeme tarihi). Yoksa ayarlardan tahmin edilir. */
  hakedisler?(k: Kimlik, ayarlar: KanalAyarlari, baslangic: Date, bitis: Date): AsyncGenerator<Hakedis[]>;
  siparisSayfalari(k: Kimlik, ayarlar: KanalAyarlari, baslangic: Date): AsyncGenerator<OrtakSiparis[]>;
  /** Pazaryerinde yeni ürün oluşturma (kategori, özellik, marka) */
  listeleme?: Listeleyici;
}

/* ------------------------------ HTTP yardımcısı ------------------------------ */

export class KanalHatasi extends Error {
  constructor(
    m: string,
    readonly durum?: number,
  ) {
    super(m);
    this.name = "KullaniciHatasi";
  }
}

/**
 * JSON istek: zaman aşımı, yönlendirme yasağı, Türkçe hata. kanalAdi hata mesajlarında kullanılır.
 * 401/403 → kimlik hatası; 429 → hız sınırı.
 */
export async function jsonIstek<T>(
  kanalAdi: string,
  url: string,
  init: { method?: string; headers?: Record<string, string>; govde?: unknown; zamanAsimi?: number } = {},
): Promise<{ veri: T; basliklar: Headers }> {
  let r: Response;
  try {
    r = await fetch(url, {
      method: init.method ?? "GET",
      headers: { Accept: "application/json", ...(init.govde !== undefined ? { "Content-Type": "application/json" } : {}), ...init.headers },
      body: init.govde !== undefined ? JSON.stringify(init.govde) : undefined,
      signal: AbortSignal.timeout(init.zamanAsimi ?? 30_000),
      cache: "no-store",
      redirect: "error",
    });
  } catch (e) {
    throw new KanalHatasi(
      (e as Error).name === "TimeoutError" ? `${kanalAdi} 30 saniyede yanıt vermedi.` : `${kanalAdi} sunucusuna bağlanılamadı.`,
    );
  }
  const metin = await r.text();
  let veri: unknown = null;
  try {
    veri = metin ? JSON.parse(metin) : {};
  } catch {
    /* JSON değil */
  }
  if (!r.ok) {
    const m = veri as Record<string, unknown> | null;
    const ayrinti = String(m?.message ?? m?.errorMessage ?? (m?.errors as { message?: string }[] | undefined)?.[0]?.message ?? m?.error ?? "")
      .replace(/<[^>]+>/g, "")
      .slice(0, 200);
    if (r.status === 401 || r.status === 403) throw new KanalHatasi(`${kanalAdi} kimlik bilgilerini kabul etmedi (${r.status})${ayrinti ? `: ${ayrinti}` : ""}.`, r.status);
    if (r.status === 429) throw new KanalHatasi(`${kanalAdi} istek sınırına ulaşıldı; birkaç dakika sonra tekrar denenir.`, 429);
    throw new KanalHatasi(`${kanalAdi} hata verdi (${r.status})${ayrinti ? `: ${ayrinti}` : ""}.`, r.status);
  }
  if (veri === null) throw new KanalHatasi(`${kanalAdi} beklenmeyen bir yanıt verdi (JSON değil).`);
  return { veri: veri as T, basliklar: r.headers };
}

export const basicAuth = (kullanici: string, sifre: string) => `Basic ${Buffer.from(`${kullanici}:${sifre}`).toString("base64")}`;

/** n'li parçalara böl */
export function parcala<T>(dizi: T[], n: number): T[][] {
  const sonuc: T[][] = [];
  for (let i = 0; i < dizi.length; i += n) sonuc.push(dizi.slice(i, i + n));
  return sonuc;
}

export const sayi = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
export const tlKurus = (v: unknown) => Math.max(0, Math.round(sayi(v) * 100));
export const htmlsiz = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&#8211;/g, "–")
    .replace(/&quot;/g, '"')
    .trim();

export const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Kanal ayarındaki liste fiyatını (kuruş) uzakEk JSON'ından okur */
export function ekOku(uzakEk: string | null): Record<string, unknown> {
  if (!uzakEk) return {};
  try {
    const v = JSON.parse(uzakEk) as unknown;
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** [baslangic, simdi] aralığını en fazla gun günlük pencerelere böler */
export function pencereler(baslangic: Date, gun: number, simdi = new Date()): [Date, Date][] {
  const sonuc: [Date, Date][] = [];
  let a = baslangic.getTime();
  const son = simdi.getTime();
  while (a < son) {
    const b = Math.min(son, a + gun * 86_400_000);
    sonuc.push([new Date(a), new Date(b)]);
    a = b;
  }
  return sonuc;
}

/** Kanalın bir sipariş için bildirdiği kesinti ve ödeme (TL) */
export type Hakedis = {
  siparisNo: string;
  /** Kanal paket kimliği biliniyorsa */
  uzakId?: string | null;
  komisyonTl: number;
  /** Kargo, hizmet bedeli gibi diğer kesintiler */
  digerKesintiTl?: number;
  saticiHakedisiTl: number;
  odemeTarihi: Date | null;
};

/** Mağaza ayarındaki kesinti varsayımları (KDV dahil) */
export type KesintiAyari = { komisyonYuzde: number; kargoKurus: number; hizmetKurus: number; hakedisGun: number };
export const KESINTI_VARSAYILAN: KesintiAyari = { komisyonYuzde: 0, kargoKurus: 0, hizmetKurus: 0, hakedisGun: 14 };
export function kesintiAyari(ayarlar: KanalAyarlari | null | undefined): KesintiAyari {
  const k = (ayarlar?.kesinti ?? {}) as Partial<KesintiAyari>;
  const n = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : d);
  return {
    komisyonYuzde: n(k.komisyonYuzde, KESINTI_VARSAYILAN.komisyonYuzde),
    kargoKurus: n(k.kargoKurus, KESINTI_VARSAYILAN.kargoKurus),
    hizmetKurus: n(k.hizmetKurus, KESINTI_VARSAYILAN.hizmetKurus),
    hakedisGun: n(k.hakedisGun, KESINTI_VARSAYILAN.hakedisGun),
  };
}

/** Ayarlardan tahmini kesinti ve hakediş (kuruş) */
export function tahminiKesinti(ayarlar: KanalAyarlari | null | undefined, toplamKurus: number, tarih: Date) {
  const a = kesintiAyari(ayarlar);
  const komisyonKurus = Math.round((toplamKurus * a.komisyonYuzde) / 100);
  const hakedisKurus = toplamKurus - komisyonKurus - a.kargoKurus - a.hizmetKurus;
  const hakedisTarihi = new Date(tarih.getTime() + 3 * 3600_000 + a.hakedisGun * 86_400_000).toISOString().slice(0, 10);
  return { komisyonKurus, kargoKurus: a.kargoKurus, hizmetKurus: a.hizmetKurus, hakedisKurus, hakedisTarihi };
}
