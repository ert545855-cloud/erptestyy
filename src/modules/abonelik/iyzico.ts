import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { platformAyari } from "@/modules/platform/ayarlar";

/**
 * iyzico Abonelik (Subscription) API istemcisi — IYZWSv2 kimlik doğrulama.
 * Belgeler: https://docs.iyzico.com/en/products/subscription
 */

export class IyzicoHatasi extends Error {
  constructor(
    m: string,
    public kod?: string,
  ) {
    super(m);
    this.name = "AbonelikHatasi";
  }
}

/** Platform iyzico anahtarları: süper admin panelindeki ayar ortam değişkenlerinin önüne geçer */
export async function platformIyzico(): Promise<{ api: string; gizli: string; taban: string; isyeri: string } | null> {
  const p = await platformAyari("iyzico");
  if (p) return { api: p.apiKey, gizli: p.secretKey, taban: p.canli ? "https://api.iyzipay.com" : "https://sandbox-api.iyzipay.com", isyeri: p.merchantId };
  const e = env();
  if (!e.IYZICO_API_KEY || !e.IYZICO_SECRET_KEY) return null;
  return { api: e.IYZICO_API_KEY, gizli: e.IYZICO_SECRET_KEY, taban: e.IYZICO_BASE_URL, isyeri: e.IYZICO_MERCHANT_ID ?? "" };
}

async function anahtarlar() {
  const a = await platformIyzico();
  if (!a) throw new IyzicoHatasi("Online ödeme henüz yapılandırılmamış. Lütfen destek ekibiyle iletişime geçin.");
  return a;
}

/** IYZWSv2: base64("apiKey:<api>&randomKey:<rnd>&signature:<hex(HMAC_SHA256(rnd + path + body, secret))>") */
export function yetkiBasligi(api: string, gizli: string, yol: string, govde: string, rnd: string) {
  const imza = createHmac("sha256", gizli).update(rnd + yol + govde).digest("hex");
  return `IYZWSv2 ${Buffer.from(`apiKey:${api}&randomKey:${rnd}&signature:${imza}`).toString("base64")}`;
}

async function istek<T>(yontem: "GET" | "POST", yol: string, govde?: unknown): Promise<T> {
  const { api, gizli, taban } = await anahtarlar();
  const rnd = `${Date.now()}${randomBytes(6).toString("hex")}`;
  const metin = govde === undefined ? "" : JSON.stringify(govde);
  const yanit = await fetch(`${taban}${yol}`, {
    method: yontem,
    headers: {
      Authorization: yetkiBasligi(api, gizli, yol.split("?")[0]!, metin, rnd),
      "x-iyzi-rnd": rnd,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: yontem === "POST" ? metin : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const veri = (await yanit.json().catch(() => ({}))) as { status?: string; errorMessage?: string; errorCode?: string } & T;
  if (veri.status !== "success") {
    throw new IyzicoHatasi(veri.errorMessage ?? `iyzico isteği başarısız (${yanit.status})`, veri.errorCode);
  }
  return veri;
}

export type IyzicoMusteri = {
  name: string;
  surname: string;
  email: string;
  gsmNumber: string;
  identityNumber: string;
  billingAddress: { contactName: string; city: string; country: string; address: string; zipCode?: string };
};

export async function checkoutBaslat(p: { planRef: string; musteri: IyzicoMusteri; callbackUrl: string; conversationId: string }) {
  return istek<{ token: string; checkoutFormContent: string; tokenExpireTime: number }>("POST", "/v2/subscription/checkoutform/initialize", {
    locale: "tr",
    conversationId: p.conversationId,
    callbackUrl: p.callbackUrl,
    pricingPlanReferenceCode: p.planRef,
    subscriptionInitialStatus: "ACTIVE",
    customer: { ...p.musteri, shippingAddress: p.musteri.billingAddress },
  });
}

export async function checkoutSonucu(token: string) {
  return istek<{
    data: {
      referenceCode: string;
      parentReferenceCode?: string;
      pricingPlanReferenceCode: string;
      customerReferenceCode: string;
      subscriptionStatus: string;
      startDate?: number;
      endDate?: number;
    };
  }>("GET", `/v2/subscription/checkoutform/${encodeURIComponent(token)}`);
}

export async function abonelikIptal(ref: string) {
  return istek("POST", `/v2/subscription/subscriptions/${encodeURIComponent(ref)}/cancel`, { subscriptionReferenceCode: ref });
}

export async function abonelikYukselt(ref: string, yeniPlanRef: string) {
  return istek<{ data: { referenceCode: string } }>("POST", `/v2/subscription/subscriptions/${encodeURIComponent(ref)}/upgrade`, {
    subscriptionReferenceCode: ref,
    newPricingPlanReferenceCode: yeniPlanRef,
    upgradePeriod: "NOW",
    useTrial: false,
    resetRecurrenceCount: true,
  });
}

export async function kartGuncellemeBaslat(p: { abonelikRef: string; callbackUrl: string }) {
  return istek<{ token: string; checkoutFormContent: string }>("POST", "/v2/subscription/card-update/checkoutform/initialize", {
    locale: "tr",
    callbackUrl: p.callbackUrl,
    subscriptionReferenceCode: p.abonelikRef,
  });
}

export type IyzicoWebhook = {
  orderReferenceCode: string;
  customerReferenceCode: string;
  subscriptionReferenceCode: string;
  iyziReferenceCode: string;
  iyziEventType: "subscription.order.success" | "subscription.order.failure" | string;
  iyziEventTime: number;
  merchantId?: string;
};

/**
 * X-IYZ-SIGNATURE-V3 (abonelik biçimi):
 * hex(HMAC_SHA256(secretKey, merchantId + secretKey + iyziEventType + subscriptionReferenceCode + orderReferenceCode + customerReferenceCode))
 */
export async function webhookImzasiDogru(w: IyzicoWebhook, baslik: string | null): Promise<boolean> {
  const k = await platformIyzico();
  if (!baslik || !k?.gizli || !k.isyeri) return false;
  const beklenen = createHmac("sha256", k.gizli)
    .update(`${k.isyeri}${k.gizli}${w.iyziEventType}${w.subscriptionReferenceCode}${w.orderReferenceCode}${w.customerReferenceCode}`)
    .digest("hex");
  const a = Buffer.from(beklenen);
  const b = Buffer.from(baslik.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}
