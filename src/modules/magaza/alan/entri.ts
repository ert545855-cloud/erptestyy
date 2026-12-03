import "server-only";
import { isIPv4 } from "node:net";

export function alanSatisiAcik() {
  return Boolean(
    process.env.ENTRI_APPLICATION_ID &&
    process.env.ENTRI_SECRET &&
    isIPv4(process.env.STOREFRONT_IPV4 ?? ""),
  );
}

export async function satinAlmaBaglantisi(
  alan: string,
  kod: string,
  firma: string,
) {
  const applicationId = process.env.ENTRI_APPLICATION_ID;
  if (!alanSatisiAcik())
    throw new Error("Alan adı satış hizmeti henüz yapılandırılmadı.");
  const post = async (
    yol: string,
    govde: unknown,
    headers: Record<string, string> = {},
  ) => {
    const yanit = await fetch(`https://api.goentri.com/${yol}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(govde),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!yanit.ok) throw new Error("Alan adı sağlayıcısına bağlanılamadı.");
    return yanit.json();
  };
  const { auth_token } = await post("token", {
    applicationId,
    secret: process.env.ENTRI_SECRET,
    product: "sell",
  });
  if (!auth_token) throw new Error("Alan adı sağlayıcısı oturumu açılamadı.");
  const { link, job_id } = await post(
    "sharing/sell",
    {
      applicationId,
      config: {
        userId: firma,
        prefilledDomain: alan,
        dnsRecords: [
          {
            type: "A",
            host: "@",
            value: process.env.STOREFRONT_IPV4,
            ttl: 300,
          },
          { type: "TXT", host: "_swipeverse", value: kod, ttl: 300 },
        ],
      },
    },
    { Authorization: `Bearer ${auth_token}`, applicationId: applicationId! },
  );
  const url = new URL(link);
  if (url.origin !== "https://app.goentri.com" || !job_id)
    throw new Error("Geçersiz satın alma bağlantısı.");
  return { url: url.href, jobId: String(job_id) };
}
