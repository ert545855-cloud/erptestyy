import { NextResponse, type NextRequest } from "next/server";
import { headers } from "next/headers";
import { kiraciGetir, kiraciOku, izinVar } from "@/modules/kiraci/baglam";
import { belgePdfOlustur } from "@/modules/satis/pdf";

export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const slug = (await headers()).get("x-firma-slug") ?? req.nextUrl.searchParams.get("firma");
  if (!slug) return NextResponse.json({ hata: "Firma belirtilmedi" }, { status: 400 });
  const k = await kiraciGetir(slug);
  if (!izinVar(k, "satis")) return NextResponse.json({ hata: "Yetkiniz yok" }, { status: 403 });
  try {
    const { pdf, dosyaAdi } = await kiraciOku(k, (tx) => belgePdfOlustur(tx, id));
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${dosyaAdi}"`,
        "cache-control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ hata: "Belge bulunamadı" }, { status: 404 });
  }
}
