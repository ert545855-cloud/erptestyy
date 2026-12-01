import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import type { Tx } from "@/db";
import { birimler, kategoriler, kdvOranlari, stokHareketleri, urunler } from "@/db/schema";
import type { Kiraci } from "@/modules/kiraci/baglam";
import { urunSemasi } from "./sema";
import { urunKaydet, varsayilanDepo } from "./servis";
import { KullaniciHatasi } from "@/lib/islem";

export const ICE_AKTARMA_BASLIKLARI = [
  "Ad",
  "Stok Kodu",
  "Barkod",
  "Kategori",
  "Birim",
  "Alış Fiyatı",
  "Satış Fiyatı",
  "KDV",
  "Kritik Stok",
  "Açılış Stoğu",
];

export const ICE_AKTARMA_ORNEK = ["Örnek Ürün", "URN-001", "8690000000001", "Genel", "ADET", "100,00", "150,00", 20, 5, 10];

/** Başlığı karşılaştırma için sadeleştirir: küçük harf, Türkçe harfler ASCII, boşluk/noktalama yok */
const sade = (s: string) =>
  s
    .toLocaleLowerCase("tr-TR")
    .replace(/ç/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ş/g, "s")
    .replace(/ü/g, "u")
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]/g, "");

/** Her alan için kabul edilen başlık yazımları (sadeleştirilmiş). Pazaryeri ve muhasebe programı dışa aktarımları dahil. */
const ESANLAMLI: Record<string, string[]> = {
  Ad: ["ad", "adi", "urunadi", "urun", "urunismi", "isim", "stokadi", "malzemeadi", "baslik", "urunbasligi", "name", "productname", "title"],
  "Stok Kodu": ["stokkodu", "urunkodu", "kod", "sku", "saticistokkodu", "stokkod", "malzemekodu", "modelkodu", "code", "productcode", "merchantsku"],
  Barkod: ["barkod", "barkodno", "barcode", "ean", "gtin"],
  Kategori: ["kategori", "kategoriadi", "grup", "urungrubu", "category"],
  Birim: ["birim", "olcubirimi", "unit"],
  "Alış Fiyatı": ["alisfiyati", "alis", "maliyet", "alisfiyat", "birimmaliyet", "cost", "purchaseprice"],
  "Satış Fiyatı": ["satisfiyati", "satis", "fiyat", "satisfiyat", "birimfiyat", "etiketfiyati", "price", "saleprice", "trendyoldasatilacakfiyat"],
  KDV: ["kdv", "kdvorani", "kdvyuzdesi", "vergiorani", "vat", "vatrate"],
  "Kritik Stok": ["kritikstok", "minimumstok", "minstok", "kritikseviye"],
  "Açılış Stoğu": ["acilisstogu", "acilisstok", "stok", "stokadedi", "stokmiktari", "miktar", "adet", "envanter", "quantity", "stock"],
};

/** Tam eşleşme yoksa başlığın içinde aranan ifadeler (ör. "Ürün Adı (Türkçe)", "Satış Fiyatı ₺", "KDV %") */
const ICINDE: Record<string, string[]> = {
  Ad: ["urunadi", "urunismi", "urunbasligi", "productname", "stokadi"],
  "Stok Kodu": ["stokkodu", "urunkodu", "modelkodu", "sku"],
  Barkod: ["barkod", "barcode", "gtin", "ean"],
  Kategori: ["kategori", "category"],
  "Alış Fiyatı": ["alisfiyat", "maliyet"],
  "Satış Fiyatı": ["satisfiyat", "satilacakfiyat"],
  KDV: ["kdv"],
  "Kritik Stok": ["kritikstok", "minimumstok"],
  "Açılış Stoğu": ["stokadedi", "stokmiktari", "mevcutstok", "acilisstog"],
};

/** Başlığın hangi standart alana karşılık geldiği; tanınmıyorsa undefined */
function alanBul(baslik: string, dolu: Set<string>): string | undefined {
  const s = sade(baslik);
  if (!s) return undefined;
  const tam = Object.keys(ESANLAMLI).find((a) => !dolu.has(a) && ESANLAMLI[a]!.includes(s));
  if (tam) return tam;
  return Object.keys(ICINDE).find((a) => !dolu.has(a) && ICINDE[a]!.some((x) => s.includes(x)));
}

/** Bir satırın başlık satırı olma puanı: tanınan sütun sayısı (ürün adı sütunu yoksa 0) */
export function baslikPuani(hucreler: string[]): number {
  const dolu = new Set<string>();
  for (const h of hucreler) {
    const a = alanBul(h, dolu);
    if (a) dolu.add(a);
  }
  return dolu.has("Ad") ? dolu.size : 0;
}

/** Dosyadaki başlıkları standart başlıklara çevirir; tanınmayan sütunlar yok sayılır */
export function basliklariEsle(satirlar: Record<string, string>[]): Record<string, string>[] {
  if (!satirlar.length) return satirlar;
  const harita = new Map<string, string>();
  const dolu = new Set<string>();
  const basliklar = [...new Set(satirlar.flatMap((r) => Object.keys(r)))].filter((b) => b !== "__satir");
  // Önce tam eşleşmeler, sonra "içinde geçen"ler: "Stok" sütunu "Stok Kodu"nu kapmasın
  for (const tur of ["tam", "icinde"] as const) {
    for (const b of basliklar) {
      if (harita.has(b)) continue;
      const s = sade(b);
      const a =
        tur === "tam"
          ? Object.keys(ESANLAMLI).find((x) => !dolu.has(x) && ESANLAMLI[x]!.includes(s))
          : Object.keys(ICINDE).find((x) => !dolu.has(x) && ICINDE[x]!.some((y) => s.includes(y)));
      if (a) {
        harita.set(b, a);
        dolu.add(a);
      }
    }
  }
  return satirlar.map((r) => {
    const o: Record<string, string> = {};
    for (const [b, v] of Object.entries(r)) {
      const alan = harita.get(b);
      if (alan && !(alan in o)) o[alan] = v;
    }
    if (r.__satir) o.__satir = r.__satir;
    return o;
  });
}

/** "₺1.250,00", "1250 TL", "1,250.00" → tutar metni; boşsa "0" */
const tutarMetni = (v: string | undefined) => {
  const t = (v ?? "").replace(/[₺$€\s]|TL|TRY/gi, "");
  if (!t) return "0";
  // Hem nokta hem virgül varsa sondaki ondalık ayırıcıdır
  let n = t;
  if (t.includes(".") && t.includes(",")) n = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "") : t.replace(/,/g, "").replace(".", ",");
  // 2'den fazla kuruş hanesi (12,375) yuvarlanır
  const m = n.match(/^(\d+),(\d{3,})$/);
  return m ? Number(`${m[1]}.${m[2]}`).toFixed(2).replace(".", ",") : n;
};

/**
 * Excel'den toplu ürün aktarımı. Stok koduna göre: varsa günceller, yoksa ekler.
 * Hatalı satırlar atlanır ve raporlanır; geçerli satırlar kaydedilir.
 */
export async function urunleriIceAktar(tx: Tx, k: Pick<Kiraci, "firma" | "kullanici" | "paket">, hamSatirlar: Record<string, string>[]) {
  const satirlar = basliklariEsle(hamSatirlar);
  if (hamSatirlar.length && !satirlar.some((r) => r["Ad"]))
    throw new KullaniciHatasi(`Ürün adı sütunu bulunamadı. Başlık satırında “Ad” ya da “Ürün Adı” sütunu olmalı. Okunan başlıklar: ${[...new Set(hamSatirlar.flatMap((r) => Object.keys(r)))].filter((b) => b !== "__satir").slice(0, 8).join(", ")}`);
  const [b, kdv, kat] = await Promise.all([
    tx.select().from(birimler),
    tx.select().from(kdvOranlari),
    tx.select().from(kategoriler).where(isNull(kategoriler.deletedAt)),
  ]);
  const birimBul = (s: string) =>
    b.find((x) => x.kisaltma.toLocaleUpperCase("tr-TR") === s.toLocaleUpperCase("tr-TR") || x.ad.toLocaleLowerCase("tr-TR") === s.toLocaleLowerCase("tr-TR"));
  const varsayilanKdv = kdv.find((x) => x.varsayilan) ?? kdv[0];
  const katHarita = new Map(kat.map((c) => [c.ad.toLocaleLowerCase("tr-TR"), c.id]));
  const depoId = await varsayilanDepo(tx);

  let eklenen = 0;
  let guncellenen = 0;
  const hatalar: { satir: number; mesaj: string }[] = [];

  for (let i = 0; i < satirlar.length; i++) {
    const r = satirlar[i]!;
    const satirNo = Number(r.__satir) || i + 2;
    try {
      const birim = birimBul(r["Birim"] || "ADET");
      if (!birim) throw new Error(`Birim bulunamadı: ${r["Birim"]}`);
      let kdvOran = r["KDV"] ? Number(String(r["KDV"]).replace("%", "").replace(",", ".")) : varsayilanKdv?.oran;
      // Yüzde biçimli hücre 0,2 olarak gelebilir
      if (kdvOran !== undefined && kdvOran > 0 && kdvOran < 1) kdvOran = Math.round(kdvOran * 100);
      const kdvKaydi = kdv.find((x) => x.oran === kdvOran);
      if (!kdvKaydi) throw new Error(`KDV oranı tanımlı değil: ${r["KDV"]}`);

      let kategoriId: string | undefined;
      const katAd = r["Kategori"]?.trim();
      if (katAd) {
        kategoriId = katHarita.get(katAd.toLocaleLowerCase("tr-TR"));
        if (!kategoriId) {
          const [c] = await tx.insert(kategoriler).values({ firmaId: k.firma.id, ad: katAd }).returning({ id: kategoriler.id });
          kategoriId = c!.id;
          katHarita.set(katAd.toLocaleLowerCase("tr-TR"), kategoriId);
        }
      }

      const [mevcut] = await tx
        .select({ id: urunler.id })
        .from(urunler)
        .where(and(eq(urunler.stokKodu, r["Stok Kodu"] ?? ""), isNull(urunler.deletedAt)))
        .limit(1);

      const g = urunSemasi.safeParse({
        id: mevcut?.id,
        ad: r["Ad"],
        stokKodu: r["Stok Kodu"],
        barkod: r["Barkod"] || undefined,
        kategoriId,
        birimId: birim.id,
        kdvOraniId: kdvKaydi.id,
        alisFiyati: tutarMetni(r["Alış Fiyatı"]),
        satisFiyati: tutarMetni(r["Satış Fiyatı"]),
        kdvDahil: true,
        kritikStok: r["Kritik Stok"] || "0",
      });
      if (!g.success) throw new Error(g.error.issues.map((x) => x.message).join("; "));

      // Her satır kendi savepoint'inde: hatalı satır diğerlerini bozmasın
      await tx.transaction(async (sp) => {
        const id = await urunKaydet(sp, k, g.data);
        const acilis = r["Açılış Stoğu"] ? Number(String(r["Açılış Stoğu"]).replace(",", ".")) : 0;
        if (!mevcut && acilis > 0) {
          await sp.insert(stokHareketleri).values({
            firmaId: k.firma.id,
            urunId: id,
            depoId,
            tip: "giris",
            miktar: acilis.toFixed(3),
            aciklama: "Excel açılış stoğu",
            kullaniciId: k.kullanici.id,
          });
        }
      });
      if (mevcut) guncellenen++;
      else eklenen++;
    } catch (e) {
      hatalar.push({ satir: satirNo, mesaj: e instanceof Error ? e.message : "Bilinmeyen hata" });
    }
  }
  return { eklenen, guncellenen, hatalar };
}
