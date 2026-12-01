/** Excel okuma: resim ve grafik içeren dosyalar (exceljs "anchors" hatası) da okunur */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { excelOku, sablonExcel } from "@/lib/excel";

const oku = (ad: string) => {
  const b = readFileSync(path.join(__dirname, "veri", ad));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

describe("excelOku", () => {
  it("grafikli dosyadaki satırları okur", async () => {
    expect(await excelOku(oku("grafikli.xlsx"))).toEqual([
      { "Stok kodu": "A-1", Ad: "Kalem", "Satış fiyatı": "12,5", Stok: "10", __satir: "2" },
      { "Stok kodu": "A-2", Ad: "Defter", "Satış fiyatı": "30", Stok: "5", __satir: "3" },
    ]);
  });
  it("resimli dosyadaki satırları okur", async () => {
    expect(await excelOku(oku("resimli.xlsx"))).toEqual([{ "Stok kodu": "B-1", Ad: "Çanta", "Satış fiyatı": "450", Stok: "3", __satir: "2" }]);
  });
  it("şablon dosyası okunur; bozuk dosya anlaşılır hata verir", async () => {
    const b = await sablonExcel(["Stok kodu", "Ad"], ["X-1", "Örnek"]);
    expect(await excelOku(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)).toEqual([{ "Stok kodu": "X-1", Ad: "Örnek", __satir: "2" }]);
    await expect(excelOku(new TextEncoder().encode("excel değil").buffer as ArrayBuffer)).rejects.toThrow(/Farklı kaydet/);
  });
});

describe("başlık eşleştirme", () => {
  it("farklı yazımları standart başlıklara çevirir, tanınmayanları atar", async () => {
    const { basliklariEsle } = await import("@/modules/stok/ice-aktar");
    expect(
      basliklariEsle([{ "ÜRÜN ADI": "Kupa", "stok kodu": "K-1", "Barkod No": "869", "Satış Fiyatı (KDV Dahil)": "120", "KDV Oranı": "%20", Stok: "7", Renk: "Mavi" }]),
    ).toEqual([{ Ad: "Kupa", "Stok Kodu": "K-1", Barkod: "869", "Satış Fiyatı": "120", KDV: "%20", "Açılış Stoğu": "7" }]);
    expect(basliklariEsle([{ Ad: "X", "Stok Kodu": "Y" }])).toEqual([{ Ad: "X", "Stok Kodu": "Y" }]);
  });
});

describe("üstte başlık satırları olan katalog", () => {
  it("sütun adlarının bulunduğu satırı bulur, ₺ biçimli sayıları ham değerle okur", async () => {
    const { baslikPuani, basliklariEsle } = await import("@/modules/stok/ice-aktar");
    const satirlar = basliklariEsle(await excelOku(oku("katalog-baslikli.xlsx"), 5000, baslikPuani));
    expect(satirlar).toHaveLength(3);
    expect(satirlar[0]).toEqual({
      "Stok Kodu": "CC-ESP-001",
      Ad: "Espresso Çekirdek 250 g",
      Kategori: "Kahve",
      Barkod: "8690000000101",
      "Alış Fiyatı": "180,5",
      "Satış Fiyatı": "349,9",
      KDV: "1",
      "Açılış Stoğu": "40",
      __satir: "5",
    });
    expect(satirlar[1]!["Satış Fiyatı"]).toBe("899,999");
  });
});
