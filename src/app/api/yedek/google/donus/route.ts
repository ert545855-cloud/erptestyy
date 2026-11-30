import { NextResponse, type NextRequest } from "next/server";
import { durumDogrula, durumSlug } from "@/lib/oauth-durum";
import { firmaAdresi } from "@/lib/adresler";
import { izinVar, kiraciGetir, kiraciOku } from "@/modules/kiraci/baglam";
import { driveBagla, yedekAl, type Vt } from "@/modules/yedek/servis";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Google izin dönüşü: hesap kaydedilir ve ilk yedek hemen alınır */
export async function GET(req: NextRequest) {
  const durum = req.nextUrl.searchParams.get("state") ?? "";
  const slug = durumSlug(durum);
  if (!slug) return NextResponse.json({ hata: "Geçersiz istek" }, { status: 400 });
  const geri = (sonuc: string) => NextResponse.redirect(firmaAdresi(slug, `/eklentiler/yedek?sonuc=${encodeURIComponent(sonuc)}`));
  const k = await kiraciGetir(slug);
  if (!izinVar(k, "eklentiler", "duzenle") || !durumDogrula("drive", durum, k.kullanici.id)) return geri("gecersiz");
  const kod = req.nextUrl.searchParams.get("code");
  if (!kod) return geri("reddedildi");
  const vt: Vt = (fn) => kiraciOku(k, fn);
  try {
    await driveBagla(vt, { firmaId: k.firma.id, kullaniciId: k.kullanici.id }, kod);
  } catch {
    return geri("hata");
  }
  await yedekAl(vt, k.firma.id).catch(() => undefined);
  return geri("ok");
}
