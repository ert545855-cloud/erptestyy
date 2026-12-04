/** Fiyat ve giderler TL, oranlar yüzde. Sonuçlar bir ürün içindir. */
export type Senaryo = {
  fiyat: number;
  maliyet: number;
  kdv: number;
  indirim: number;
  komisyon: number;
  kargo: number;
  hizmet: number;
  reklam: number;
  giderKdv: number;
  hedef: number;
};

export function kampanyaHesapla(s: Senaryo) {
  if (
    Object.values(s).some((v) => !Number.isFinite(v) || v < 0) ||
    [s.kdv, s.indirim, s.komisyon, s.giderKdv, s.hedef].some((v) => v > 100) ||
    s.fiyat <= 0
  )
    return null;
  const netOran = 1 / (1 + s.kdv / 100);
  const giderCarpani = 1 + s.giderKdv / 100;
  const komisyonOrani = s.komisyon / 100 / giderCarpani;
  const sabit = s.maliyet + (s.kargo + s.hizmet + s.reklam) / giderCarpani;
  function sonuc(indirim: number) {
    const brut = Math.round(s.fiyat * (100 - indirim)) / 100;
    const net = brut * netOran;
    const kar = net - brut * komisyonOrani - sabit;
    return { brut, kar, marj: net > 0 ? (kar / net) * 100 : null };
  }
  function esik(hedef: number) {
    const kalan = netOran * (1 - hedef / 100) - komisyonOrani;
    return kalan > 0 ? Math.ceil((sabit / kalan) * 100 - 1e-8) / 100 : null;
  }
  return {
    liste: sonuc(0),
    kampanya: sonuc(s.indirim),
    basabas: esik(0),
    hedefFiyat: esik(s.hedef),
  };
}
