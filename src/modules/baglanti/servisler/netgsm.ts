import "server-only";
import { z } from "zod";
import { cepTelefonu, istek, ServisHatasi, type KimlikDegerleri, type Servis } from "../tanim";

const KOK = "https://api.netgsm.com.tr";
const basic = (k: KimlikDegerleri) => `Basic ${Buffer.from(`${k.kullanici}:${k.sifre}`).toString("base64")}`;

/** Netgsm sonuç kodları */
const KODLAR: Record<string, string> = {
  "20": "Mesaj metni hatalı ya da çok uzun.",
  "30": "Netgsm kullanıcı adı/şifresi hatalı ya da API erişim izni yok (Netgsm paneli → Ayarlar → API işlemleri).",
  "40": "Mesaj başlığı (gönderici adı) Netgsm'de tanımlı değil.",
  "50": "İYS kontrollü gönderim yapılamıyor (alıcının izni yok).",
  "51": "İYS marka kodu tanımlı değil.",
  "60": "Hesapta SMS paketi/kredisi yok.",
  "70": "Hatalı ya da eksik parametre.",
  "80": "Gönderim sınırı aşıldı.",
  "85": "Aynı numaraya kısa sürede çok fazla aynı mesaj.",
};

/**
 * SMS gönderir (REST v2). iysfilter "0": bilgilendirme mesajı (tahsilat, kargo gibi); ticari ileti değildir.
 * Döndürür: Netgsm iş numarası.
 */
export async function smsGonder(k: KimlikDegerleri, mesajlar: { no: string; msg: string }[]): Promise<string> {
  const liste = mesajlar.map((m) => {
    const no = cepTelefonu(m.no);
    if (!no) throw new ServisHatasi(`Geçersiz cep telefonu: ${m.no}`);
    return { no, msg: m.msg.slice(0, 900) };
  });
  const r = await istek("Netgsm", `${KOK}/sms/rest/v2/send`, {
    method: "POST",
    headers: { Authorization: basic(k) },
    govde: { msgheader: k.baslik, encoding: "TR", iysfilter: "0", appname: "SwipeVerseERP", messages: liste },
  });
  if (r.durum === 401 || r.durum === 403) throw new ServisHatasi(KODLAR["30"]!);
  const v = r.json() as { code?: string; jobid?: string; description?: string };
  if (v.code !== "00") throw new ServisHatasi(KODLAR[v.code ?? ""] ?? `Netgsm SMS'i kabul etmedi (kod ${v.code ?? r.durum}).`);
  return String(v.jobid ?? "");
}

export const netgsmServisi: Servis = {
  tur: "netgsm",
  eklenti: "sms",
  ad: "Netgsm SMS",
  aciklama: "Tahsilat hatırlatma, kargo bildirimi ve elle gönderilen SMS'ler Netgsm hesabınızdan gider.",
  yardim: [
    "Netgsm web paneline girin → sağ üstte Ayarlar → Alt kullanıcı hesapları / API işlemleri.",
    "API erişimini açın; kullanıcı adınız genelde 850 ile başlayan abone numaranızdır.",
    "Gönderici adı (başlık), Netgsm'de onaylı SMS başlığınızdır (ör. FIRMAADI).",
    "Gönderilen mesajlar bilgilendirme amaçlıdır (İYS gerektirmez); kampanya SMS'i bu modülle gönderilmez.",
  ],
  alanlar: [
    { ad: "kullanici", etiket: "Kullanıcı adı (abone no)", tip: "metin", acik: true, ipucu: "850xxxxxxx" },
    { ad: "sifre", etiket: "API şifresi", tip: "gizli" },
    { ad: "baslik", etiket: "Gönderici adı (SMS başlığı)", tip: "metin", acik: true, ipucu: "FIRMAADI" },
  ],
  kimlikSemasi: z.object({
    kullanici: z.string().trim().min(5, "Kullanıcı adını girin").max(30),
    sifre: z.string().min(4, "API şifresini girin").max(100),
    baslik: z.string().trim().min(2, "Gönderici adını girin").max(11, "Gönderici adı en fazla 11 karakter"),
  }),
  async baglantiTesti(k) {
    // Başlık listesi: kimlik doğrulaması ve başlığın tanımlı olduğunu birlikte kontrol eder
    const r = await istek("Netgsm", `${KOK}/sms/rest/v2/msgheader`, { headers: { Authorization: basic(k) } });
    if (r.durum === 401 || r.durum === 403) throw new ServisHatasi(KODLAR["30"]!);
    let basliklar: string[] = [];
    try {
      const v = r.json() as { code?: string; msgheaders?: string[] };
      if (v.code && v.code !== "00") throw new ServisHatasi(KODLAR[v.code] ?? `Netgsm hata kodu ${v.code}`);
      basliklar = v.msgheaders ?? [];
    } catch (e) {
      if (e instanceof ServisHatasi && !/beklenmeyen/.test(e.message)) throw e;
    }
    if (basliklar.length && !basliklar.includes(k.baslik!)) {
      throw new ServisHatasi(`"${k.baslik}" başlığı bu hesapta yok. Tanımlı başlıklar: ${basliklar.join(", ")}`);
    }
    return { bilgi: basliklar.length ? `başlık doğrulandı (${basliklar.length} başlık)` : "kimlik bilgileri kaydedildi; test SMS'i ile doğrulayın" };
  },
};
