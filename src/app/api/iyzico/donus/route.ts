import { NextResponse, type NextRequest } from "next/server";
import { odemeDonusu } from "@/modules/abonelik/servis";
import { firmaAdresi } from "@/lib/adresler";

export const runtime = "nodejs";

/** iyzico ödeme formu callback'i (POST, form-urlencoded: token) */
export async function POST(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const slug = sp.get("firma") ?? "";
  const paket = sp.get("paket") ?? "";
  const periyot = sp.get("periyot") === "yillik" ? "yillik" : "aylik";
  const fd = await req.formData().catch(() => null);
  const token = String(fd?.get("token") ?? "");
  if (!/^[a-z0-9-]{3,40}$/.test(slug) || !token) {
    return NextResponse.json({ hata: "Geçersiz istek" }, { status: 400 });
  }
  try {
    await odemeDonusu({ slug, token, paketKod: paket, periyot });
    return NextResponse.redirect(firmaAdresi(slug, "/abonelik?sonuc=basarili"), 303);
  } catch (e) {
    console.error("[iyzico] dönüş hatası:", e);
    return NextResponse.redirect(firmaAdresi(slug, "/abonelik?sonuc=hata"), 303);
  }
}
