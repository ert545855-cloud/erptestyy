/**
 * Modül bazlı izin modeli. Roller veritabanında (roller + rol_izinleri) tutulur;
 * aşağıdakiler yeni firmaya kopyalanan VARSAYILAN şablonlardır.
 * Firma ileride kendi özel rolünü ekleyebilir (Ayarlar → Roller).
 */

export const MODULLER = {
  stok: "Ürün ve Stok",
  cari: "Cari Hesaplar",
  satis: "Satış ve Satın Alma",
  kasa: "Kasa ve Banka",
  raporlar: "Raporlar",
  ariza: "Arıza ve Bakım",
  eklentiler: "Eklentiler",
  ayarlar: "Firma Ayarları",
  kullanicilar: "Kullanıcılar ve Roller",
  abonelik: "Abonelik ve Fatura",
} as const;

export const EYLEMLER = {
  goruntule: "Görüntüleme",
  olustur: "Oluşturma",
  duzenle: "Düzenleme",
  sil: "Silme",
  disa_aktar: "Dışa aktarma",
} as const;

export type Modul = keyof typeof MODULLER;
export type Eylem = keyof typeof EYLEMLER;
export type IzinAnahtari = `${Modul}:${Eylem}`;

/** Paketten bağımsız her zaman erişilebilen modüller */
export const PAKETTEN_BAGIMSIZ: Modul[] = ["ayarlar", "kullanicilar", "abonelik"];

const tumEylemler = Object.keys(EYLEMLER) as Eylem[];
const tumu = (m: Modul) => tumEylemler.map((e) => [m, e] as const);

export const VARSAYILAN_ROLLER: {
  kod: string;
  ad: string;
  aciklama: string;
  izinler: (readonly [Modul, Eylem])[];
}[] = [
  {
    kod: "sahip",
    ad: "Sahip",
    aciklama: "Her şey + abonelik ve fatura yönetimi",
    izinler: (Object.keys(MODULLER) as Modul[]).flatMap(tumu),
  },
  {
    kod: "yonetici",
    ad: "Yönetici",
    aciklama: "Kullanıcı yönetimi ve abonelik hariç tüm modüller",
    izinler: (["stok", "cari", "satis", "kasa", "raporlar", "ariza", "eklentiler", "ayarlar"] as Modul[]).flatMap(tumu),
  },
  {
    kod: "personel",
    ad: "Personel",
    aciklama: "Satış yapar, stok ve carileri görüntüler; rapor göremez",
    izinler: [
      ["satis", "goruntule"],
      ["satis", "olustur"],
      ["stok", "goruntule"],
      ["cari", "goruntule"],
    ],
  },
  {
    kod: "teknisyen",
    ad: "Teknisyen",
    aciklama: "Arıza ve bakım iş emirlerini görür, üzerine alır ve kapatır",
    izinler: [
      ["ariza", "goruntule"],
      ["ariza", "olustur"],
      ["ariza", "duzenle"],
      ["cari", "goruntule"],
    ],
  },
  {
    kod: "muhasebe",
    ad: "Muhasebe",
    aciklama: "Cari, fatura ve raporlar; yalnızca okuma ve dışa aktarma",
    izinler: (["cari", "satis", "raporlar", "kasa", "stok"] as Modul[]).flatMap((m) => [
      [m, "goruntule"] as const,
      [m, "disa_aktar"] as const,
    ]),
  },
];
