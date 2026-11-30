import { bekleyenleriGonder } from "@/modules/mesaj/servis";
import type { AyarAlani, EklentiTanimi } from "../tipler";

const ayarlar: AyarAlani[] = [
  { ad: "kargoBildirimi", etiket: "Sipariş kargoya verilince müşteriye takip numarasını gönder", tip: "onay", varsayilan: true },
  { ad: "tahsilatHatirlatma", etiket: "Vadesi geçen alacaklarda ödeme bağlantılı hatırlatma gönder", tip: "onay", varsayilan: false },
];

/** SMS (Netgsm) ve WhatsApp eklentileri: bağlantı E-ticaret değil, Eklentiler → <ad> → Bağlantı sayfasından kurulur */
function mesajEklentisi(kod: "sms" | "whatsapp"): EklentiTanimi {
  return {
    kod,
    ad: kod === "sms" ? "SMS (Netgsm)" : "WhatsApp Business",
    aciklama:
      kod === "sms"
        ? "Netgsm hesabınızla müşterilere SMS gönderir: tahsilat hatırlatma, kargo bildirimi ve elle mesaj."
        : "WhatsApp Business Platform (Cloud API) ile onaylı şablonla müşterilere WhatsApp mesajı gönderir.",
    kategori: "iletisim",
    surum: "1.0.0",
    yazar: "SwipeVerse",
    ayarAlanlari: ayarlar,
    menu: [{ etiket: kod === "sms" ? "SMS" : "WhatsApp", yol: `/eklentiler/baglanti/${kod === "sms" ? "netgsm" : "whatsapp"}` }],
    // Kuyruktaki mesajlar 5 dakikada bir gönderilir (elle gönderimler hemen gider)
    periyodik: async (b) => {
      await bekleyenleriGonder(b.vt, 100);
    },
  };
}

export const smsEklentisi = mesajEklentisi("sms");
export const whatsappEklentisi = mesajEklentisi("whatsapp");
