import { describe, expect, it } from "vitest";
import { bolYuvarla, kdvHaricFiyat, kurusaCevir, miktarBin, satirHesapla, tutarYazi } from "@/lib/para";
import { gunEkle, gunFarki, isoTarih, tarihYazi } from "@/lib/tarih";
import { tcknGecerli, vknGecerli } from "@/modules/cari/sema";
import { sluglastir } from "@/lib/utils";
import { kontrastRenk, temaCss } from "@/lib/tema";

describe("para (kuruş, tam sayı)", () => {
  it("Türkçe biçimli tutarları kuruşa çevirir", () => {
    expect(kurusaCevir("1.234,56")).toBe(123456);
    expect(kurusaCevir("1234,5")).toBe(123450);
    expect(kurusaCevir("1234.56")).toBe(123456);
    expect(kurusaCevir("1.234")).toBe(123400);
    expect(kurusaCevir("₺ 99,99")).toBe(9999);
    expect(kurusaCevir("0,1")).toBe(10);
    expect(kurusaCevir("-5,00")).toBe(-500);
    expect(kurusaCevir("")).toBe(0);
    expect(() => kurusaCevir("12,345")).toThrow();
    expect(() => kurusaCevir("abc")).toThrow();
  });

  it("0,1 + 0,2 kayan nokta hatası yapmaz", () => {
    expect(kurusaCevir("0,1") + kurusaCevir("0,2")).toBe(30);
  });

  it("biçimler", () => {
    expect(tutarYazi(123456789)).toBe("1.234.567,89");
    expect(tutarYazi(-5)).toBe("-0,05");
  });

  it("satır hesabı: miktar × fiyat − iskonto + KDV", () => {
    // 2,5 kg × 10,00 TL, %10 iskonto, %20 KDV
    const h = satirHesapla({ miktarBin: miktarBin("2,5"), birimFiyatKurus: 1000, iskontoX100: 1000, kdvOrani: 20 });
    expect(h.brutKurus).toBe(2500);
    expect(h.iskontoKurus).toBe(250);
    expect(h.tutarKurus).toBe(2250);
    expect(h.kdvKurus).toBe(450);
    expect(h.toplamKurus).toBe(2700);
  });

  it("KDV dahil fiyattan KDV hariç fiyat", () => {
    expect(kdvHaricFiyat(12000, 20)).toBe(10000);
    expect(kdvHaricFiyat(11000, 10)).toBe(10000);
    expect(kdvHaricFiyat(101, 1)).toBe(100);
  });

  it("yarım yukarı yuvarlama", () => {
    expect(bolYuvarla(5, 2)).toBe(3);
    expect(bolYuvarla(-5, 2)).toBe(-3);
    expect(bolYuvarla(4, 3)).toBe(1);
  });
});

describe("tarih (GG.AA.YYYY)", () => {
  it("dönüştürür ve doğrular", () => {
    expect(isoTarih("05.03.2026")).toBe("2026-03-05");
    expect(isoTarih("5.3.2026")).toBe("2026-03-05");
    expect(tarihYazi("2026-03-05")).toBe("05.03.2026");
    expect(() => isoTarih("31.02.2026")).toThrow();
    expect(() => isoTarih("2026/03/05")).toThrow();
  });
  it("gün aritmetiği", () => {
    expect(gunEkle("2026-12-30", 3)).toBe("2027-01-02");
    expect(gunFarki("2026-01-01", "2026-03-01")).toBe(59);
  });
});

describe("kimlik doğrulama algoritmaları", () => {
  it("VKN", () => {
    expect(vknGecerli("1234567891")).toBe(false);
    expect(vknGecerli("1234567890")).toBe(true);
    expect(vknGecerli("123")).toBe(false);
  });
  it("TCKN", () => {
    expect(tcknGecerli("10000000146")).toBe(true);
    expect(tcknGecerli("12345678901")).toBe(false);
  });
});

describe("yardımcılar", () => {
  it("alt alan adı üretimi", () => {
    expect(sluglastir("Çağrı Şişecam Ürün Ltd. Şti.")).toBe("cagri-sisecam-urun-ltd-sti");
    expect(sluglastir("İĞDE ıhlamur")).toBe("igde-ihlamur");
  });
  it("tema CSS'i güvenli üretir", () => {
    expect(kontrastRenk("#ffffff")).toBe("#0a0a0a");
    expect(kontrastRenk("#1e3a8a")).toBe("#ffffff");
    const css = temaCss({ anaRenk: "#059669", ozelCss: "</style><script>alert(1)</script>" });
    expect(css).toContain("--primary:#059669");
    expect(css).not.toMatch(/<\/style/i);
  });
});
