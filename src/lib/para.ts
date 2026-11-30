/**
 * Para yardımcıları. Tüm tutarlar KURUŞ cinsinden tam sayıdır (float yok).
 */

const tlBicim = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY",
  minimumFractionDigits: 2,
});

/** 123456 → "₺1.234,56" */
export function tl(kurus: number | bigint | null | undefined): string {
  const k = Number(kurus ?? 0);
  return tlBicim.format(k / 100);
}

/** 123456 → "1.234,56" (para birimi simgesiz) */
export function tutarYazi(kurus: number | bigint | null | undefined): string {
  const k = Number(kurus ?? 0);
  const negatif = k < 0;
  const mutlak = Math.abs(k);
  const tam = Math.floor(mutlak / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const kesir = (mutlak % 100).toString().padStart(2, "0");
  return `${negatif ? "-" : ""}${tam},${kesir}`;
}

/**
 * Kullanıcı girdisini kuruşa çevirir. "1.234,56" | "1234,56" | "1234.56" | "1234" kabul edilir.
 * Kayan nokta hesabı yapılmaz; metin üzerinden ayrıştırılır.
 */
export function kurusaCevir(girdi: string | number): number {
  if (typeof girdi === "number") {
    if (!Number.isFinite(girdi)) throw new Error("Geçersiz tutar");
    return Math.round(girdi * 100);
  }
  let s = girdi.trim().replace(/\s|₺|TL/gi, "");
  if (s === "") return 0;
  const negatif = s.startsWith("-");
  if (negatif) s = s.slice(1);
  const sonVirgul = s.lastIndexOf(",");
  const sonNokta = s.lastIndexOf(".");
  let tamKisim: string;
  let kesirKisim = "";
  if (sonVirgul > -1 && sonVirgul > sonNokta) {
    tamKisim = s.slice(0, sonVirgul).replace(/\./g, "");
    kesirKisim = s.slice(sonVirgul + 1);
  } else if (sonNokta > -1 && sonVirgul === -1 && s.length - sonNokta - 1 !== 3) {
    // "1234.56" → ondalık nokta
    tamKisim = s.slice(0, sonNokta);
    kesirKisim = s.slice(sonNokta + 1);
  } else {
    tamKisim = s.replace(/[.,]/g, "");
  }
  if (!/^\d*$/.test(tamKisim) || !/^\d*$/.test(kesirKisim) || kesirKisim.length > 2) {
    throw new Error("Geçersiz tutar biçimi");
  }
  const kurus = Number(tamKisim || "0") * 100 + Number((kesirKisim + "00").slice(0, 2));
  if (!Number.isSafeInteger(kurus)) throw new Error("Tutar çok büyük");
  return negatif ? -kurus : kurus;
}

/**
 * Satır hesabı (tam sayı aritmetiği).
 * miktarBin: miktar × 1000 (3 ondalık), iskontoX100: yüzde × 100, kdvOrani: tam yüzde.
 * Yuvarlama: bankacı yuvarlaması değil, Türkiye'de yaygın olan "yarım yukarı".
 */
export function satirHesapla(p: {
  miktarBin: number;
  birimFiyatKurus: number;
  iskontoX100?: number;
  kdvOrani: number;
}) {
  const brut = bolYuvarla(p.miktarBin * p.birimFiyatKurus, 1000);
  const iskonto = bolYuvarla(brut * (p.iskontoX100 ?? 0), 10000);
  const tutar = brut - iskonto;
  const kdv = bolYuvarla(tutar * p.kdvOrani, 100);
  return { brutKurus: brut, iskontoKurus: iskonto, tutarKurus: tutar, kdvKurus: kdv, toplamKurus: tutar + kdv };
}

/** KDV dahil fiyattan KDV hariç fiyatı bulur (kuruş) */
export function kdvHaricFiyat(kdvDahilKurus: number, kdvOrani: number): number {
  return bolYuvarla(kdvDahilKurus * 100, 100 + kdvOrani);
}

/** Tam sayı bölme, yarım yukarı yuvarlama (negatiflerde simetrik) */
export function bolYuvarla(pay: number, payda: number): number {
  const isaret = Math.sign(pay) * Math.sign(payda) || 1;
  const a = Math.abs(pay);
  const b = Math.abs(payda);
  return isaret * Math.floor((2 * a + b) / (2 * b));
}

/** "1,5" | "1.5" | 2 → 1500 (miktar × 1000) */
export function miktarBin(girdi: string | number): number {
  const s = String(girdi).trim().replace(",", ".");
  if (!/^-?\d+(\.\d{1,3})?$/.test(s)) throw new Error("Geçersiz miktar");
  const [tam, kesir = ""] = s.replace("-", "").split(".");
  const deger = Number(tam) * 1000 + Number((kesir + "000").slice(0, 3));
  return s.startsWith("-") ? -deger : deger;
}

export function miktarYazi(miktar: string | number): string {
  const n = Number(miktar);
  return new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 3 }).format(n);
}
