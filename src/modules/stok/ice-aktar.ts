import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import type { Tx } from "@/db";
import { birimler, kategoriler, kdvOranlari, stokHareketleri, urunler } from "@/db/schema";
import type { Kiraci } from "@/modules/kiraci/baglam";
import { urunSemasi } from "./sema";
import { urunKaydet, varsayilanDepo } from "./servis";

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

/**
 * Excel'den toplu ürün aktarımı. Stok koduna göre: varsa günceller, yoksa ekler.
 * Hatalı satırlar atlanır ve raporlanır; geçerli satırlar kaydedilir.
 */
export async function urunleriIceAktar(tx: Tx, k: Pick<Kiraci, "firma" | "kullanici" | "paket">, satirlar: Record<string, string>[]) {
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
    const satirNo = i + 2;
    try {
      const birim = birimBul(r["Birim"] || "ADET");
      if (!birim) throw new Error(`Birim bulunamadı: ${r["Birim"]}`);
      const kdvOran = r["KDV"] ? Number(String(r["KDV"]).replace("%", "")) : varsayilanKdv?.oran;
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
        alisFiyati: r["Alış Fiyatı"] || "0",
        satisFiyati: r["Satış Fiyatı"] || "0",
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
