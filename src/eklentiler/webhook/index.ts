import { createHmac } from "node:crypto";
import type { EklentiTanimi, OlayAdi, OlayVerileri } from "../tipler";

export const WEBHOOK_OLAYLARI: OlayAdi[] = [
  "belge.onaylandi",
  "belge.iptal",
  "pos.satis",
  "stok.hareket",
  "cari.olusturuldu",
  "tahsilat.kaydedildi",
  "urun.olusturuldu",
];

/** Özel ağ adreslerine (SSRF) istek atılmasını engeller */
export function webhookUrlGuvenli(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const h = u.hostname;
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return false;
    if (/^(10|127|0)\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^169\.254\./.test(h)) return false;
    if (h.startsWith("[")) return false; // IPv6 literal
    return true;
  } catch {
    return false;
  }
}

export function webhookImzasi(gizli: string, zaman: string, govde: string): string {
  return createHmac("sha256", gizli).update(`${zaman}.${govde}`).digest("hex");
}

function sonrakiIsleyici<O extends OlayAdi>(olay: O) {
  return async (
    b: { firmaId: string; webhooklar: { url: string; olaylar: string[]; gizliAnahtar: string }[] },
    veri: OlayVerileri[O],
  ) => {
    const hedefler = b.webhooklar.filter((w) => w.olaylar.includes(olay) || w.olaylar.includes("*"));
    await Promise.allSettled(
      hedefler.map(async (w) => {
        if (!webhookUrlGuvenli(w.url)) return;
        const govde = JSON.stringify({ olay, firmaId: b.firmaId, zaman: new Date().toISOString(), veri });
        const zaman = Math.floor(Date.now() / 1000).toString();
        await fetch(w.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-erp-olay": olay,
            "x-erp-zaman": zaman,
            "x-erp-imza": webhookImzasi(w.gizliAnahtar, zaman, govde),
          },
          body: govde,
          signal: AbortSignal.timeout(8000),
          redirect: "error",
        });
      }),
    );
  };
}

export const webhookEklentisi: EklentiTanimi = {
  kod: "webhook",
  ad: "Webhook Entegrasyonu",
  aciklama:
    "Fatura, cari, stok olaylarını kendi sistemlerinize (muhasebe, e-ticaret, n8n, Zapier) HTTP ile iletir. İstekler HMAC-SHA256 ile imzalanır.",
  kategori: "entegrasyon",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  sonrakiOlaylar: Object.fromEntries(WEBHOOK_OLAYLARI.map((o) => [o, sonrakiIsleyici(o)])) as EklentiTanimi["sonrakiOlaylar"],
  menu: [{ etiket: "Webhook'lar", yol: "/eklentiler/webhook" }],
};
