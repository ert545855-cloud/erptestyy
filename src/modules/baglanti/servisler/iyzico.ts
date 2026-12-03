import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { yetkiBasligi } from "@/modules/abonelik/iyzico";
import { istek, ServisHatasi, type KimlikDegerleri, type Servis } from "../tanim";

/** Firmanın KENDİ iyzico üye işyeri hesabı (müşterilerinden kartla tahsilat). Platform aboneliğinden ayrıdır. */
const kok = (k: KimlikDegerleri) => (k.ortam === "sandbox" ? "https://sandbox-api.iyzipay.com" : "https://api.iyzipay.com");

async function cagir<T>(k: KimlikDegerleri, yol: string, govde: unknown): Promise<T & { status: string; errorMessage?: string; errorCode?: string }> {
  const rnd = `${Date.now()}${randomBytes(6).toString("hex")}`;
  const metin = JSON.stringify(govde);
  const r = await istek("iyzico", `${kok(k)}${yol}`, {
    method: "POST",
    ham: metin,
    headers: { Authorization: yetkiBasligi(k.apiKey!, k.secretKey!, yol, metin, rnd), "x-iyzi-rnd": rnd, "Content-Type": "application/json" },
  });
  const v = r.json() as T & { status: string; errorMessage?: string; errorCode?: string };
  if (v.status !== "success") {
    if (r.durum === 401 || v.errorCode === "1001") throw new ServisHatasi("iyzico API anahtarı ya da gizli anahtar hatalı.");
    throw new ServisHatasi(`iyzico: ${v.errorMessage ?? `istek başarısız (HTTP ${r.durum})`}`);
  }
  return v;
}

export type OdemeAlici = { id: string; ad: string; soyad: string; eposta: string; telefon: string; kimlikNo: string; il: string; adres: string; ip: string };

/** Ortak ödeme formunu (iyzico'nun barındırdığı sayfa) başlatır; kullanıcı paymentPageUrl'e yönlendirilir */
export async function odemeFormuBaslat(
  k: KimlikDegerleri,
  p: { sepetId: string; tutarKurus: number; aciklama: string; donusUrl: string; alici: OdemeAlici; taksit?: number[]; fiziksel?: boolean },
): Promise<{ token: string; sayfa: string; gecerlilikSaniye: number }> {
  const tutar = (p.tutarKurus / 100).toFixed(2);
  const adres = { contactName: `${p.alici.ad} ${p.alici.soyad}`.slice(0, 100), city: p.alici.il, country: "Turkey", address: p.alici.adres.slice(0, 250) };
  const v = await cagir<{ token: string; paymentPageUrl: string; tokenExpireTime?: number }>(k, "/payment/iyzipos/checkoutform/initialize/auth/ecom", {
    locale: "tr",
    conversationId: p.sepetId,
    price: tutar,
    paidPrice: tutar,
    currency: "TRY",
    basketId: p.sepetId,
    paymentGroup: "PRODUCT",
    callbackUrl: p.donusUrl,
    enabledInstallments: p.taksit ?? [1, 2, 3, 6],
    buyer: {
      id: p.alici.id,
      name: p.alici.ad.slice(0, 50),
      surname: p.alici.soyad.slice(0, 50),
      gsmNumber: p.alici.telefon,
      email: p.alici.eposta,
      identityNumber: p.alici.kimlikNo,
      registrationAddress: adres.address,
      ip: p.alici.ip,
      city: adres.city,
      country: "Turkey",
    },
    billingAddress: adres,
    ...(p.fiziksel ? { shippingAddress: adres } : {}),
    basketItems: [{ id: p.sepetId, name: p.aciklama.slice(0, 100), category1: p.fiziksel ? "Mağaza" : "Tahsilat", itemType: p.fiziksel ? "PHYSICAL" : "VIRTUAL", price: tutar }],
  });
  if (!v.token || !v.paymentPageUrl) throw new ServisHatasi("iyzico: Ödeme oturumu açılamadı.");
  return { token: v.token, sayfa: v.paymentPageUrl, gecerlilikSaniye: Math.max(1, Number(v.tokenExpireTime) || 1800) };
}

/** Ödeme formu sonucunu iyzico'dan sorgular (dönüş isteğindeki veriye güvenilmez) */
export async function odemeSonucu(k: KimlikDegerleri, token: string, sepetId: string) {
  const v = await cagir<{ paymentStatus?: string; paymentId?: string; paidPrice?: number; price?: number; basketId?: string; currency?: string }>(
    k,
    "/payment/iyzipos/checkoutform/auth/ecom/detail",
    { locale: "tr", conversationId: sepetId, token },
  );
  return { basarili: v.paymentStatus === "SUCCESS", odemeId: v.paymentId ?? null, tutarKurus: Math.round(Number(v.paidPrice ?? v.price ?? 0) * 100), sepetId: v.basketId ?? null, paraBirimi: v.currency ?? null };
}

export const iyzicoServisi: Servis = {
  tur: "iyzico",
  eklenti: "tahsilat_hatirlatma",
  ad: "iyzico ile online tahsilat",
  aciklama: "Müşterilerinize ödeme bağlantısı gönderin; kartla ödenen tutar cariye tahsilat olarak kendiliğinden işlenir.",
  yardim: [
    "iyzico üye işyeri panelinize girin (merchant.iyzipay.com) → Ayarlar → Firma Ayarları.",
    "API Anahtarı ve Güvenlik Anahtarı'nı kopyalayın. Denemek için sandbox-merchant.iyzipay.com anahtarlarını \"Sandbox\" ortamıyla kullanın.",
    "Ödenen tutar seçtiğiniz kasa/banka (POS) hesabına ve müşterinin carisine tahsilat olarak yazılır.",
  ],
  alanlar: [
    { ad: "ortam", etiket: "Ortam", tip: "secim", acik: true, secenekler: [{ deger: "canli", etiket: "Canlı" }, { deger: "sandbox", etiket: "Sandbox (deneme)" }] },
    { ad: "apiKey", etiket: "API anahtarı", tip: "metin" },
    { ad: "secretKey", etiket: "Güvenlik anahtarı", tip: "gizli" },
  ],
  kimlikSemasi: z.object({
    ortam: z.enum(["canli", "sandbox"]).default("canli"),
    apiKey: z.string().trim().min(10, "API anahtarını girin").max(200),
    secretKey: z.string().trim().min(10, "Güvenlik anahtarını girin").max(200),
  }),
  async baglantiTesti(k) {
    // Kart BIN sorgusu kimlik doğrulaması ister; ücret oluşturmaz
    await cagir(k, "/payment/bin/check", { locale: "tr", conversationId: "baglanti-testi", binNumber: "554960" });
    return { bilgi: k.ortam === "sandbox" ? "Sandbox anahtarları doğrulandı" : "Canlı anahtarlar doğrulandı" };
  },
};
