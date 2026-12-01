import "server-only";
import { sade } from "@/lib/iller";
import type { Kimlik } from "./kanal";

/**
 * Pazaryerinde yeni ürün oluşturma (listeleme). Her pazaryeri kategori ağacını, kategori özelliklerini ve
 * özellik değerlerini kendi koduyla verir; gönderim kuyruğa girer ve takip kimliğiyle sonucu sorulur.
 */
export type Secenek = { id: string; ad: string };
export type KategoriOzelligi = {
  id: string;
  ad: string;
  zorunlu: boolean;
  /** Serbest metin girilebilir */
  serbest: boolean;
  coklu: boolean;
  /** Renk/beden gibi varyant özelliği */
  varyant: boolean;
  /** Seçenekleri kategoriyle birlikte gelenler (yoksa ozellikDegerleri ile istenir) */
  degerler?: Secenek[];
};
export type OzellikSecimi = { id: string; ad: string; degerId?: string | null; deger?: string | null };

export type ListelemeGirdisi = {
  barkod: string;
  stokKodu: string;
  /** Aynı ürünün varyantlarını gruplayan ana kod */
  anaKod: string;
  baslik: string;
  aciklama: string;
  kategoriId: string;
  markaId?: string | null;
  markaAdi?: string | null;
  ozellikler: OzellikSecimi[];
  satisFiyatiTl: number;
  listeFiyatiTl: number;
  stok: number;
  kdvOrani: number;
  gorseller: string[];
  desi: number;
  hazirlikGun: number;
  /** Pazaryerine özel ek bilgi (ör. N11 teslimat şablonu) */
  ek?: Record<string, string>;
};

export type ListelemeSatirDurumu = { barkod: string; durum: "bekliyor" | "basarili" | "hata"; hata?: string | null };

export interface Listeleyici {
  /** Yaprak kategoriler arasında arama: "Kadın > Giyim > Elbise" biçiminde yol döner */
  kategoriAra(k: Kimlik, aranan: string): Promise<Secenek[]>;
  ozellikler(k: Kimlik, kategoriId: string): Promise<KategoriOzelligi[]>;
  ozellikDegerleri(k: Kimlik, kategoriId: string, ozellikId: string): Promise<Secenek[]>;
  /** Marka ayrı bir listeden seçiliyorsa (Trendyol); yoksa marka metin olarak gönderilir */
  markaAra?(k: Kimlik, aranan: string): Promise<Secenek[]>;
  /** N11 teslimat şablonu gibi ek alanlar */
  ekAlanlar?: { ad: string; etiket: string; ipucu?: string }[];
  gonder(k: Kimlik, girdiler: ListelemeGirdisi[]): Promise<string>;
  durum(k: Kimlik, takipId: string): Promise<{ bitti: boolean; satirlar: ListelemeSatirDurumu[] }>;
}

/* ------------------------------ Kategori ağacı önbelleği ------------------------------ */

type Dugum = { id: string | number; name: string; subCategories?: Dugum[]; leaf?: boolean };
type DuzKategori = { id: string; yol: string; arama: string };
const agaclar = new Map<string, { liste: DuzKategori[]; zaman: number }>();

/** İç içe kategori ağacını yaprak listesine çevirir */
export function yapraklar(dugumler: Dugum[], ust: string[] = []): DuzKategori[] {
  const sonuc: DuzKategori[] = [];
  for (const d of dugumler) {
    const yol = [...ust, d.name];
    if (d.subCategories?.length) sonuc.push(...yapraklar(d.subCategories, yol));
    else sonuc.push({ id: String(d.id), yol: yol.join(" > "), arama: sade(yol.join(" ")) });
  }
  return sonuc;
}

/** Kategori ağacını (tüm satıcılar için aynı) 12 saat önbellekte tutar ve içinde arar */
export async function agactaAra(anahtar: string, getir: () => Promise<DuzKategori[]>, aranan: string, enFazla = 30): Promise<Secenek[]> {
  let o = agaclar.get(anahtar);
  if (!o || Date.now() - o.zaman > 12 * 3600_000) {
    o = { liste: await getir(), zaman: Date.now() };
    agaclar.set(anahtar, o);
  }
  const kelimeler = sade(aranan).length ? aranan.split(/\s+/).map(sade).filter(Boolean) : [];
  if (kelimeler.length === 0) return [];
  return o.liste
    .filter((k) => kelimeler.every((w) => k.arama.includes(w)))
    .sort((a, b) => a.yol.length - b.yol.length)
    .slice(0, enFazla)
    .map((k) => ({ id: k.id, ad: k.yol }));
}

/** Önbelleği sıfırlar (testler için) */
export const agacOnbellegiSifirla = () => agaclar.clear();
