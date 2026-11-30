import { NextResponse, type NextRequest } from "next/server";
import { headers } from "next/headers";
import { kiraciGetir, kiraciOku, izinVar } from "@/modules/kiraci/baglam";
import { urunGetir, urunListesi } from "@/modules/stok/servis";
import { posFiyati } from "@/modules/satis/servis";
import { etiketPdf } from "@/lib/pdf";

export const runtime = "nodejs";

/** Barkod etiketi PDF: ?id=<ürün>&adet=12 veya ürün listesi filtresiyle (her üründen 1) */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const slug = (await headers()).get("x-firma-slug") ?? sp.get("firma");
  if (!slug) return NextResponse.json({ hata: "Firma belirtilmedi" }, { status: 400 });
  const k = await kiraciGetir(slug);
  if (!izinVar(k, "stok")) return NextResponse.json({ hata: "Yetkiniz yok" }, { status: 403 });
  const adet = Math.min(300, Math.max(1, Number(sp.get("adet") ?? 1) || 1));

  const urunler = await kiraciOku(k, async (tx) => {
    const id = sp.get("id");
    if (id) {
      const u = await urunGetir(tx, id);
      return u
        ? [{ ad: u.urun.ad, stokKodu: u.urun.stokKodu, barkod: u.urun.barkod, fiyatKurus: posFiyati({ satisFiyatiKurus: u.urun.satisFiyatiKurus, kdvDahil: u.urun.kdvDahil, kdvOrani: u.kdvOrani }) }]
        : [];
    }
    const l = await urunListesi(tx, { arama: sp.get("q") ?? undefined, kategoriId: sp.get("kategori") ?? undefined, kritik: sp.get("kritik") === "1", sayfaBoyutu: 300 });
    return l.satirlar.map((u) => ({ ad: u.ad, stokKodu: u.stokKodu, barkod: u.barkod, fiyatKurus: posFiyati({ satisFiyatiKurus: u.satisFiyatiKurus, kdvDahil: u.kdvDahil, kdvOrani: u.kdvOrani }) }));
  });

  const pdf = await etiketPdf(urunler, sp.get("id") ? adet : 1);
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "content-type": "application/pdf", "content-disposition": 'inline; filename="etiketler.pdf"', "cache-control": "private, no-store" },
  });
}
