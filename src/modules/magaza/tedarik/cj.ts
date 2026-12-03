import "server-only";
import { z } from "zod";

const adres = "https://developers.cjdropshipping.com/api2.0/v1/";
export class TedarikHatasi extends Error {}
export class CJReddetti extends TedarikHatasi {
  constructor(readonly kod: number) {
    super("CJ isteği reddetti. Sağlayıcı kodu " + kod);
  }
}

async function istek<T>(
  yol: string,
  sema: z.ZodType<T>,
  token?: string,
  veri?: unknown,
) {
  let yanit;
  try {
    const res = await fetch(adres + yol, {
      method: veri ? "POST" : "GET",
      cache: "no-store",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        ...(token && { "CJ-Access-Token": token }),
      },
      body: veri === undefined ? undefined : JSON.stringify(veri),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error();
    yanit = await res.json();
  } catch {
    throw new TedarikHatasi(
      "CJ yanıt vermedi. Sipariş ilettiyseniz önce durumunu sorgulayın.",
    );
  }
  if (yanit?.code !== 200 || !yanit.result) {
    const kod = Number(yanit?.code);
    throw new CJReddetti(kod);
  }
  const deger = sema.safeParse(yanit.data);
  if (!deger.success)
    throw new TedarikHatasi("CJ yanıtının biçimi doğrulanamadı.");
  return deger.data;
}

export function oturumAc(apiKey: string) {
  return istek(
    "authentication/getAccessToken",
    z.object({
      accessToken: z.string().min(1),
      openId: z.union([z.number(), z.string()]).transform(String),
      accessTokenExpiryDate: z.coerce.date(),
    }),
    undefined,
    { apiKey },
  );
}

export async function stokOku(token: string, vid: string) {
  const depolar = await istek(
    "product/stock/queryByVid?vid=" + encodeURIComponent(vid),
    z.array(
      z.object({
        countryCode: z.string(),
        totalInventoryNum: z.number().int().nonnegative(),
      }),
    ),
    token,
  );
  return depolar
    .filter((d) => d.countryCode === "CN")
    .reduce((a, d) => a + d.totalInventoryNum, 0);
}

export function cjSiparis(token: string, veri: Record<string, unknown>) {
  return istek(
    "shopping/order/createOrderV2",
    z.object({
      orderId: z.string().nullish(),
      orderStatus: z.string().nullish(),
    }),
    token,
    { ...veri, fromCountryCode: "CN", payType: 3 },
  );
}

export function cjTakip(token: string, id: string) {
  return istek(
    "shopping/order/getOrderDetail?orderId=" + encodeURIComponent(id),
    z.object({
      orderId: z.string(),
      orderNum: z.string(),
      orderStatus: z.string(),
      trackNumber: z.string().nullish(),
    }),
    token,
  );
}
