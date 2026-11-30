import { NextResponse, type NextRequest } from "next/server";
import { headers } from "next/headers";
import { tumVeriExcel } from "@/modules/yedek/tum-veri";
import { kiraciGetir, kiraciOku, izinVar } from "@/modules/kiraci/baglam";
import { bugunIso } from "@/lib/tarih";

export const runtime = "nodejs";
export const maxDuration = 120;

/** KVKK / veri taşınabilirliği: firmanın tüm iş verisi tek Excel dosyasında */
export async function GET(req: NextRequest) {
  const slug = (await headers()).get("x-firma-slug") ?? req.nextUrl.searchParams.get("firma");
  if (!slug) return NextResponse.json({ hata: "Firma belirtilmedi" }, { status: 400 });
  const k = await kiraciGetir(slug);
  if (!izinVar(k, "ayarlar")) return NextResponse.json({ hata: "Yetkiniz yok" }, { status: 403 });

  const b = await kiraciOku(k, (tx) => tumVeriExcel(tx, "ERP KVKK dışa aktarma"));
  return new NextResponse(new Uint8Array(b), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${slug}-tum-veriler-${bugunIso()}.xlsx"`,
      "cache-control": "private, no-store",
    },
  });
}
