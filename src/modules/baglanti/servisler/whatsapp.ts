import "server-only";
import { z } from "zod";
import { cepTelefonu, istek, ServisHatasi, type KimlikDegerleri, type Servis } from "../tanim";

const SURUM = "v23.0";

function hata(r: { durum: number; json: () => unknown }): never {
  let m = "";
  try {
    m = ((r.json() as { error?: { message?: string } }).error?.message ?? "").slice(0, 200);
  } catch {
    /* */
  }
  if (r.durum === 401) throw new ServisHatasi("WhatsApp erişim anahtarı geçersiz ya da süresi dolmuş (kalıcı sistem kullanıcısı anahtarı kullanın).");
  throw new ServisHatasi(`WhatsApp mesajı kabul etmedi${m ? `: ${m}` : ` (HTTP ${r.durum})`}`);
}

/** Şablon parametresi satır sonu, sekme ve 4'ten fazla ardışık boşluk içeremez */
const parametre = (s: string) => s.replace(/[\r\n\t]+/g, " · ").replace(/ {4,}/g, "   ").slice(0, 1000);

/**
 * Onaylı şablonla mesaj gönderir: metin, şablonun gövdesindeki {{1}} değişkenine yazılır.
 * (24 saatlik müşteri penceresi dışında yalnız şablon mesajı gönderilebilir.)
 */
export async function whatsappGonder(k: KimlikDegerleri, telefon: string, metin: string): Promise<string> {
  const no = cepTelefonu(telefon);
  if (!no) throw new ServisHatasi(`Geçersiz cep telefonu: ${telefon}`);
  const r = await istek("WhatsApp", `https://graph.facebook.com/${SURUM}/${k.telefonId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${k.anahtar}` },
    govde: {
      messaging_product: "whatsapp",
      to: `90${no}`,
      type: "template",
      template: { name: k.sablon, language: { code: k.dil || "tr" }, components: [{ type: "body", parameters: [{ type: "text", text: parametre(metin) }] }] },
    },
  });
  if (r.durum >= 300) hata(r);
  return (r.json() as { messages?: { id: string }[] }).messages?.[0]?.id ?? "";
}

export const whatsappServisi: Servis = {
  tur: "whatsapp",
  eklenti: "whatsapp",
  ad: "WhatsApp Business",
  aciklama: "Meta'nın WhatsApp Business Platform'u (Cloud API) üzerinden onaylı şablonla mesaj gönderir.",
  yardim: [
    "business.facebook.com → WhatsApp Yöneticisi'nde işletme numaranızı ekleyin; Meta for Developers'ta bir uygulama oluşturup WhatsApp ürününü bağlayın.",
    "WhatsApp → API Kurulumu sayfasındaki \"Telefon numarası kimliği\"ni (Phone number ID) kopyalayın.",
    "İşletme Ayarları → Sistem kullanıcıları'nda bir kullanıcı oluşturup whatsapp_business_messaging izniyle KALICI erişim anahtarı üretin.",
    "Mesaj şablonları'nda Yardımcı (Utility) kategorisinde, gövdesi tek değişkenli bir şablon oluşturun, ör. \"Merhaba, {{1}}\"; onaylanınca adını buraya yazın.",
  ],
  alanlar: [
    { ad: "telefonId", etiket: "Telefon numarası kimliği (Phone number ID)", tip: "metin", acik: true },
    { ad: "anahtar", etiket: "Kalıcı erişim anahtarı", tip: "gizli", ipucu: "EAA…" },
    { ad: "sablon", etiket: "Şablon adı", tip: "metin", acik: true, ipucu: "bilgilendirme" },
    { ad: "dil", etiket: "Şablon dili", tip: "secim", acik: true, secenekler: [{ deger: "tr", etiket: "Türkçe (tr)" }, { deger: "en", etiket: "İngilizce (en)" }, { deger: "en_US", etiket: "İngilizce ABD (en_US)" }] },
  ],
  kimlikSemasi: z.object({
    telefonId: z.string().trim().regex(/^\d{6,25}$/, "Telefon numarası kimliği yalnız rakamdır."),
    anahtar: z.string().trim().min(20, "Erişim anahtarını girin").max(1000),
    sablon: z.string().trim().regex(/^[a-z0-9_]{1,512}$/, "Şablon adı küçük harf, rakam ve alt çizgiden oluşur."),
    dil: z.string().trim().default("tr"),
  }),
  async baglantiTesti(k) {
    const r = await istek("WhatsApp", `https://graph.facebook.com/${SURUM}/${k.telefonId}?fields=display_phone_number,verified_name,quality_rating`, {
      headers: { Authorization: `Bearer ${k.anahtar}` },
    });
    if (r.durum >= 300) hata(r);
    const v = r.json() as { display_phone_number?: string; verified_name?: string; quality_rating?: string };
    return { bilgi: `${v.verified_name ?? "İşletme"} · ${v.display_phone_number ?? ""}${v.quality_rating ? ` · kalite ${v.quality_rating}` : ""}`, ayarlar: { numara: v.display_phone_number ?? null } };
  },
};
