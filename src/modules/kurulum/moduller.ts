/**
 * Firmanın kurulumda seçtiği modüller. Paket hangi modüllerin satın alınabildiğini, bu seçim de firmanın
 * gerçekten hangilerini kullandığını belirler (kullanılmayan modül menüde ve ana sayfada görünmez).
 * İstemci bileşenlerinde de kullanılır: sunucuya özel içe aktarma yok.
 */

export type SecilebilirModul = "stok" | "cari" | "satis" | "kasa" | "raporlar" | "ariza" | "eklentiler";

export const SECILEBILIR_MODULLER: { kod: SecilebilirModul; ad: string; aciklama: string; gerekli?: SecilebilirModul[] }[] = [
  { kod: "cari", ad: "Cari hesaplar", aciklama: "Müşteri, tedarikçi ve kiracı kartları; borç-alacak, ekstre, vade takibi." },
  { kod: "stok", ad: "Ürün ve stok", aciklama: "Ürün kartları, barkod, depolar, stok hareketleri, sayım ve kritik stok." },
  { kod: "satis", ad: "Satış ve fatura", aciklama: "Teklif, sipariş, irsaliye, fatura; alış belgeleri; hızlı satış (POS).", gerekli: ["cari"] },
  { kod: "kasa", ad: "Kasa ve banka", aciklama: "Kasa ve banka hesapları, tahsilat-ödeme, gün sonu." },
  { kod: "ariza", ad: "Arıza ve bakım takibi", aciklama: "Arıza kaydı, teknisyen atama, SLA süreleri, periyodik bakım planları, kiracıya masraf faturası." },
  { kod: "raporlar", ad: "Raporlar ve analiz", aciklama: "Satış, stok, cari ve arıza raporları; grafikler ve dışa aktarma." },
  { kod: "eklentiler", ad: "Entegrasyonlar", aciklama: "E-ticaret ve pazaryerleri, e-fatura, kargo, SMS/WhatsApp, muhasebe aktarımı." },
];

export const SEKTOR_SABLONLARI: { kod: string; ad: string; aciklama: string; moduller: SecilebilirModul[] }[] = [
  { kod: "magaza", ad: "Mağaza / perakende", aciklama: "Kasada satış, stok ve müşteri takibi", moduller: ["cari", "stok", "satis", "kasa", "raporlar"] },
  { kod: "eticaret", ad: "E-ticaret", aciklama: "Pazaryerleri ve web sitesiyle stok-sipariş senkronu", moduller: ["cari", "stok", "satis", "kasa", "raporlar", "eklentiler"] },
  { kod: "tesis", ad: "AVM / tesis yönetimi", aciklama: "Arıza ve bakım takibi, kiracı masraf faturaları", moduller: ["ariza", "cari", "satis", "kasa", "raporlar"] },
  { kod: "toptan", ad: "Toptan / dağıtım", aciklama: "Cari, fatura, stok ve tahsilat", moduller: ["cari", "stok", "satis", "kasa", "raporlar", "eklentiler"] },
  { kod: "hizmet", ad: "Hizmet / servis", aciklama: "İş emri, müşteri ve fatura", moduller: ["ariza", "cari", "satis", "kasa"] },
];

/** Seçime gerekli modülleri ekler, bilinmeyenleri atar; katalog sırasıyla döner */
export function modulleriTamamla(secim: string[]): SecilebilirModul[] {
  const s = new Set(secim.filter((m): m is SecilebilirModul => SECILEBILIR_MODULLER.some((x) => x.kod === m)));
  for (const m of [...s]) for (const g of SECILEBILIR_MODULLER.find((x) => x.kod === m)?.gerekli ?? []) s.add(g);
  return SECILEBILIR_MODULLER.map((x) => x.kod).filter((k) => s.has(k));
}
