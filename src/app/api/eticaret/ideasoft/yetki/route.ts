import { NextResponse, type NextRequest } from "next/server";
import { durumUret } from "@/lib/oauth-durum";
import { firmaAdresi } from "@/lib/adresler";
import { izinVar, kiraciGetir, kiraciOku } from "@/modules/kiraci/baglam";
import { kimlikCoz, magazaGetir } from "@/modules/eticaret/cekirdek";
import { ideasoftYetkiAdresi } from "@/modules/eticaret/kanallar/ideasoft";

export const runtime = "nodejs";

/** Mağaza sahibini İdeasoft'un yetki ekranına yönlendirir (OAuth2 authorization_code) */
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("firma");
  if (!slug) return NextResponse.json({ hata: "Firma belirtilmedi" }, { status: 400 });
  const k = await kiraciGetir(slug);
  if (!izinVar(k, "eklentiler", "duzenle")) return NextResponse.json({ hata: "Yetkiniz yok" }, { status: 403 });
  const m = await kiraciOku(k, (tx) => magazaGetir(tx, "ideasoft"));
  if (!m) return NextResponse.redirect(firmaAdresi(slug, "/eklentiler/kanal/ideasoft?yetki=once-kaydet"));
  return NextResponse.redirect(ideasoftYetkiAdresi(kimlikCoz(m), durumUret("ideasoft", slug, k.kullanici.id)));
}
