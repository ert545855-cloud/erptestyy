/** Türkiye illeri ve plaka kodları (kargo servisleri il kodu ister) */
export const ILLER = [
  "Adana", "Adıyaman", "Afyonkarahisar", "Ağrı", "Amasya", "Ankara", "Antalya", "Artvin", "Aydın", "Balıkesir",
  "Bilecik", "Bingöl", "Bitlis", "Bolu", "Burdur", "Bursa", "Çanakkale", "Çankırı", "Çorum", "Denizli",
  "Diyarbakır", "Edirne", "Elazığ", "Erzincan", "Erzurum", "Eskişehir", "Gaziantep", "Giresun", "Gümüşhane", "Hakkari",
  "Hatay", "Isparta", "Mersin", "İstanbul", "İzmir", "Kars", "Kastamonu", "Kayseri", "Kırklareli", "Kırşehir",
  "Kocaeli", "Konya", "Kütahya", "Malatya", "Manisa", "Kahramanmaraş", "Mardin", "Muğla", "Muş", "Nevşehir",
  "Niğde", "Ordu", "Rize", "Sakarya", "Samsun", "Siirt", "Sinop", "Sivas", "Tekirdağ", "Tokat",
  "Trabzon", "Tunceli", "Şanlıurfa", "Uşak", "Van", "Yozgat", "Zonguldak", "Aksaray", "Bayburt", "Karaman",
  "Kırıkkale", "Batman", "Şırnak", "Bartın", "Ardahan", "Iğdır", "Yalova", "Karabük", "Kilis", "Osmaniye",
  "Düzce",
] as const;

/** Karşılaştırma için sadeleştirme: Türkçe harfler ASCII'ye, boşluk/noktalama yok */
export function sade(s: string): string {
  return s
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

const DIGER: Record<string, string> = { icel: "Mersin", maras: "Kahramanmaraş", urfa: "Şanlıurfa", antep: "Gaziantep", afyon: "Afyonkarahisar" };

/** "istanbul", "İSTANBUL", "34" → { ad: "İstanbul", kod: "34" }; bulunamazsa null */
export function ilBul(girdi: string | null | undefined): { ad: string; kod: string } | null {
  const g = sade(String(girdi ?? "")).replace(/^tr(?=\d)/, "");
  if (!g) return null;
  if (/^\d{1,2}$/.test(g)) {
    const ad = ILLER[Number(g) - 1];
    return ad ? { ad, kod: g.padStart(2, "0") } : null;
  }
  const ad = DIGER[g] ?? ILLER.find((x) => sade(x) === g);
  if (!ad) return null;
  return { ad, kod: String(ILLER.indexOf(ad as (typeof ILLER)[number]) + 1).padStart(2, "0") };
}

/** Serbest adres metninin sonundaki "İlçe / İl" kalıbından il ve ilçeyi ayıklar (bulunamazsa null) */
export function adrestenIl(adres: string): { il: { ad: string; kod: string }; ilce: string | null } | null {
  const parcalar = adres.split(/[\/,\n-]+/).map((x) => x.trim()).filter(Boolean);
  for (let i = parcalar.length - 1; i >= 0; i--) {
    const il = ilBul(parcalar[i]!);
    if (il) {
      // İlçe: il'den önceki parçanın son kelimesi ("... No 3 Nilüfer / Bursa" → Nilüfer)
      const onceki = i > 0 ? parcalar[i - 1]!.replace(/[\d.]+/g, " ").trim().split(/\s+/).at(-1) : null;
      return { il, ilce: onceki && onceki.length > 2 ? onceki : null };
    }
  }
  return null;
}
