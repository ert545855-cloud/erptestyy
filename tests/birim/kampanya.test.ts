import { expect, it } from "vitest";
import { kampanyaHesapla } from "@/modules/analiz/kampanya";

const s = {
  fiyat: 120,
  maliyet: 40,
  kdv: 20,
  indirim: 20,
  komisyon: 10,
  kargo: 12,
  hizmet: 0,
  reklam: 0,
  giderKdv: 20,
  hedef: 20,
};
it("listeyi ve kampanyayı aynı giderlerle karşılaştırır", () => {
  const r = kampanyaHesapla(s)!;
  expect(r.liste.kar).toBeCloseTo(40);
  expect(r.kampanya.kar).toBeCloseTo(22);
  expect(r.kampanya.marj).toBeCloseTo(27.5);
  expect(r.basabas).toBe(66.67);
  expect(r.hedefFiyat).toBe(85.72);
});
it("tam indirimi, eksik maliyeti ve ulaşılamayan hedefi ayırır", () => {
  expect(kampanyaHesapla({ ...s, indirim: 100 })?.kampanya).toEqual({
    brut: 0,
    kar: -50,
    marj: null,
  });
  expect(kampanyaHesapla({ ...s, maliyet: NaN })).toBeNull();
  expect(kampanyaHesapla({ ...s, hedef: 99 })?.hedefFiyat).toBeNull();
});
