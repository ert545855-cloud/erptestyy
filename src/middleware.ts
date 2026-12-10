import { NextResponse, type NextRequest } from "next/server";

/**
 * Kiracı çözümleme.
 *  subdomain:  acme.ornek.com/urunler  →  /f/acme/urunler   (x-firma-slug: acme)
 *              admin.ornek.com/...     →  /admin/...
 *              ornek.com, www          →  tanıtım, kayıt, giriş
 *  path:       ornek.com/f/acme/urunler (yeniden yazma yok, yalnızca başlık)
 *  single:     her şey tek firmaya     →  /f/<SINGLE_TENANT_SLUG>/...
 *
 * Not: Burada yalnızca yönlendirme yapılır. Üyelik doğrulaması sunucu tarafında
 * (src/modules/kiraci/baglam.ts) her sayfa ve işlemde ayrıca yapılır.
 */

export const AYRILMIS_ALT_ALANLAR = new Set([
  "www", "admin", "api", "app", "mail", "smtp", "ftp", "panel", "destek", "status", "cdn", "static", "docs",
]);

const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/;

export async function middleware(req: NextRequest) {
  const url = req.nextUrl.clone();
  const yol = url.pathname;
  const mod = process.env.TENANT_MODE ?? "subdomain";
  const kok = (process.env.ROOT_DOMAIN ?? "localhost:3000").toLowerCase();
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").toLowerCase();

  const basliklar = new Headers(req.headers);
  basliklar.delete("x-firma-slug"); // istemcinin sahte başlık göndermesini engelle
  basliklar.delete("x-admin-alani");
  basliklar.set("x-pathname", yol);

  const devam = () => NextResponse.next({ request: { headers: basliklar } });
  const yenidenYaz = (hedef: string) => {
    url.pathname = hedef;
    return NextResponse.rewrite(url, { request: { headers: basliklar } });
  };

  const gelen = host.split(":")[0]!;
  const ana = kok.split(":")[0]!;
  const uygulama = process.env.APP_URL ? new URL(process.env.APP_URL).hostname : ana;
  if (gelen.includes(".") && gelen !== uygulama && gelen !== ana && !gelen.endsWith(`.${ana}`)) {
    const { dogrulanmisMagaza } = await import("./app/api/tls-izin/magaza");
    const firma = await dogrulanmisMagaza(gelen);
    if (!firma) return new NextResponse("Mağaza bulunamadı", { status: 404 });
    const vitrin = `/vitrin/${firma}`;
    if (yol === vitrin || yol.startsWith(`${vitrin}/`)) return devam();
    if (yol === "/") return yenidenYaz(vitrin);
    return new NextResponse("Bulunamadı", { status: 404 });
  }
  if (yol.startsWith("/tanitim-tercihi/") || yol === "/ornek-magaza" || yol.startsWith("/vitrin/") || yol.startsWith("/odeme/")) return devam();

  // Doğrudan /f/... veya /admin/... erişimini subdomain modunda engelle (tek giriş noktası alt alan)
  if (mod === "single") {
    const slug = process.env.SINGLE_TENANT_SLUG ?? "firma";
    basliklar.set("x-firma-slug", slug);
    if (yol.startsWith("/api") || yol.startsWith("/admin")) {
      if (yol.startsWith("/admin")) basliklar.set("x-admin-alani", "1");
      return devam();
    }
    if (yol.startsWith(`/f/${slug}`)) return devam();
    // Site sayfaları (ilk kurulum, davet, yasal metinler) yeniden yazılmaz
    if (["/dene", "/kar-hesapla", "/kayit", "/kvkk", "/kosullar"].includes(yol) || yol.startsWith("/davet/")) return devam();
    return yenidenYaz(`/f/${slug}${yol === "/" ? "" : yol}`);
  }

  if (mod === "path") {
    const m = /^\/f\/([^/]+)/.exec(yol);
    if (m && SLUG.test(m[1]!)) basliklar.set("x-firma-slug", m[1]!);
    if (yol.startsWith("/admin")) basliklar.set("x-admin-alani", "1");
    return devam();
  }

  // subdomain modu
  const hostAdi = host.split(":")[0]!;
  const kokAdi = kok.split(":")[0]!;
  let alt: string | null = null;
  if (hostAdi !== kokAdi && hostAdi.endsWith(`.${kokAdi}`)) {
    alt = hostAdi.slice(0, -(kokAdi.length + 1));
  }

  if (!alt || alt === "www") {
    // Ana site: /f ve /admin yollarına doğrudan erişim yok
    if (yol.startsWith("/f/") || yol.startsWith("/admin")) {
      url.pathname = "/";
      return NextResponse.redirect(url);
    }
    return devam();
  }

  if (alt === "admin") {
    basliklar.set("x-admin-alani", "1");
    if (yol.startsWith("/api")) return devam();
    if (yol.startsWith("/admin")) return devam();
    return yenidenYaz(`/admin${yol === "/" ? "" : yol}`);
  }

  if (AYRILMIS_ALT_ALANLAR.has(alt) || !SLUG.test(alt)) {
    return new NextResponse("Bulunamadı", { status: 404 });
  }

  basliklar.set("x-firma-slug", alt);
  if (yol.startsWith("/api")) return devam();
  if (yol.startsWith(`/f/${alt}`)) return devam();
  return yenidenYaz(`/f/${alt}${yol === "/" ? "" : yol}`);
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|sw.js|manifest.webmanifest|robots.txt).*)"],
};
