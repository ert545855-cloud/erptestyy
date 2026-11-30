import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { eticaretMagazalari } from "@/db/schema";
import { durumDogrula, durumSlug } from "@/lib/oauth-durum";
import { firmaAdresi } from "@/lib/adresler";
import { izinVar, kiraciGetir, kiraciOku } from "@/modules/kiraci/baglam";
import { kimlikCoz, kimlikSakla, magazaGetir, type Vt } from "@/modules/eticaret/cekirdek";
import { ideasoftKodDegistir } from "@/modules/eticaret/kanallar/ideasoft";

export const runtime = "nodejs";

/** İdeasoft yetki dönüşü: kod belirtece çevrilir, mağaza kimliğine şifreli yazılır */
export async function GET(req: NextRequest) {
  const kod = req.nextUrl.searchParams.get("code");
  const durum = req.nextUrl.searchParams.get("state") ?? "";
  const slug = durumSlug(durum);
  if (!slug) return NextResponse.json({ hata: "Geçersiz istek" }, { status: 400 });
  const geri = (sonuc: string) => NextResponse.redirect(firmaAdresi(slug, `/eklentiler/kanal/ideasoft?yetki=${encodeURIComponent(sonuc)}`));
  const k = await kiraciGetir(slug);
  if (!izinVar(k, "eklentiler", "duzenle") || !durumDogrula("ideasoft", durum, k.kullanici.id)) return geri("gecersiz");
  if (!kod) return geri("reddedildi");
  const vt: Vt = (fn) => kiraciOku(k, fn);
  const m = await vt((tx) => magazaGetir(tx, "ideasoft"));
  if (!m) return geri("once-kaydet");
  try {
    await ideasoftKodDegistir(kimlikCoz(m), kod);
    await kimlikSakla(vt, m);
    await vt((tx) => tx.update(eticaretMagazalari).set({ aktif: true, sonHata: null }).where(eq(eticaretMagazalari.id, m.id)));
    return geri("ok");
  } catch (e) {
    await vt((tx) => tx.update(eticaretMagazalari).set({ sonHata: (e as Error).message.slice(0, 500) }).where(eq(eticaretMagazalari.id, m.id))).catch(() => undefined);
    return geri("hata");
  }
}
