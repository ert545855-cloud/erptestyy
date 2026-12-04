import { describe, expect, it } from "vitest";
import { katalogIncele, katalogOku, type Esleme } from "@/modules/magaza/tedarik/katalog-dosyasi";

const esleme: Esleme = {
  kod: "SKU", fiyat: "Fiyat", stok: "Stok", satir: "Urun",
  ayrac: ";", doviz: "EUR", kur: 40,
};

describe("Tedarikçi kataloğu", () => {
  it("CSV'de baştaki sıfırları korur ve kuru kuruşa çevirir", async () => {
    expect(await katalogOku("\uFEFFSKU;Fiyat;Stok\n001;2,50;0", esleme))
      .toEqual([{ kod: "001", maliyet: 10000, stok: 0 }]);
  });
  it("iç içe XML etiketlerini ve aynı ürün kodunun tekrarını denetler", async () => {
    const urun = "<Urun><SKU>001</SKU><Fiyat>2.5</Fiyat><Stok>3</Stok></Urun>";
    expect(await katalogOku("<Katalog><Grup>" + urun + "</Grup></Katalog>", esleme))
      .toEqual([{ kod: "001", maliyet: 10000, stok: 3 }]);
    await expect(katalogOku("<Katalog>" + urun.repeat(2) + "</Katalog>", esleme))
      .rejects.toThrow("tekrar");
  });
  it("eksi stok girilen katalogu reddeder", async () => {
    await expect(katalogOku("SKU;Fiyat;Stok\nA;1;-1", esleme)).rejects.toThrow("geçersiz");
  });
});

it("düzeltme için hatalı satırın özgün fiyatını korur, geçerli satırı ayırır", async () => {
  const sonuc = await katalogIncele("SKU;Fiyat;Stok\n001;1,25;2\n002;abc;3", esleme);
  expect(sonuc.gecerli).toEqual([{kod:"001", fiyat:"1,25", maliyet:5000, stok:2}]);
  expect(sonuc.hatalar).toMatchObject([{kod:"002", fiyat:"abc", stok:"3"}]);
});
