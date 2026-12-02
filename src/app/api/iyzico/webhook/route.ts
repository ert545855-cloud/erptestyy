import { NextResponse, type NextRequest } from "next/server";
import { webhookImzasiDogru, type IyzicoWebhook } from "@/modules/abonelik/iyzico";
import { webhookIsle } from "@/modules/abonelik/servis";

export const runtime = "nodejs";

/**
 * iyzico abonelik webhook'u. iyzico panelinde "Merchant Subscription Notification URL":
 *   https://<alanadi>/api/iyzico/webhook
 * İmza (X-IYZ-SIGNATURE-V3) doğrulanır; olaylar idempotent işlenir.
 */
export async function POST(req: NextRequest) {
  let w: IyzicoWebhook;
  try {
    w = (await req.json()) as IyzicoWebhook;
  } catch {
    return NextResponse.json({ hata: "Geçersiz gövde" }, { status: 400 });
  }
  if (!w?.subscriptionReferenceCode || !w.iyziEventType) {
    return NextResponse.json({ hata: "Eksik alan" }, { status: 400 });
  }
  const gecerli = await webhookImzasiDogru(w, req.headers.get("x-iyz-signature-v3"));
  const sonuc = await webhookIsle(w, gecerli);
  if (sonuc.durum === "imza_gecersiz") return NextResponse.json({ hata: "İmza geçersiz" }, { status: 401 });
  return NextResponse.json({ ok: true, durum: sonuc.durum });
}
