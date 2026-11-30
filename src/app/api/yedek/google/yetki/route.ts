import { NextResponse, type NextRequest } from "next/server";
import { durumUret } from "@/lib/oauth-durum";
import { firmaAdresi } from "@/lib/adresler";
import { izinVar, kiraciGetir } from "@/modules/kiraci/baglam";
import { driveYapilandirildi, driveYetkiAdresi } from "@/modules/yedek/servis";

export const runtime = "nodejs";

/** Firma yöneticisini Google izin ekranına yönlendirir */
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("firma");
  if (!slug) return NextResponse.json({ hata: "Firma belirtilmedi" }, { status: 400 });
  const k = await kiraciGetir(slug);
  if (!izinVar(k, "eklentiler", "duzenle")) return NextResponse.json({ hata: "Yetkiniz yok" }, { status: 403 });
  if (!driveYapilandirildi()) return NextResponse.redirect(firmaAdresi(slug, "/eklentiler/yedek?sonuc=yapilandirilmadi"));
  return NextResponse.redirect(driveYetkiAdresi(durumUret("drive", slug, k.kullanici.id)));
}
