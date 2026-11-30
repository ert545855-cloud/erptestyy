import { NextResponse, type NextRequest } from "next/server";
import { headers } from "next/headers";
import { kiraciGetir, kiraciOku, izinVar } from "@/modules/kiraci/baglam";
import { aySonuPaketi, ayAraligi } from "@/modules/raporlar/ay-sonu";
import { cokluTabloExcel } from "@/lib/excel";

export const runtime = "nodejs";

/** Mali müşavir ay sonu paketi (çok sayfalı Excel). ?ay=2026-11 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const slug = (await headers()).get("x-firma-slug") ?? sp.get("firma");
  if (!slug) return NextResponse.json({ hata: "Firma belirtilmedi" }, { status: 400 });
  const k = await kiraciGetir(slug);
  if (!izinVar(k, "raporlar", "disa_aktar")) return NextResponse.json({ hata: "Yetkiniz yok" }, { status: 403 });
  const ay = sp.get("ay") ?? "";
  try {
    ayAraligi(ay);
  } catch {
    return NextResponse.json({ hata: "Ay YYYY-AA biçiminde olmalı" }, { status: 400 });
  }
  const sayfalar = await kiraciOku(k, (tx) => aySonuPaketi(tx, ay));
  const dosya = await cokluTabloExcel(sayfalar);
  return new NextResponse(new Uint8Array(dosya), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${k.firma.altAlanAdi}-${ay}-ay-sonu.xlsx"`,
      "cache-control": "private, no-store",
    },
  });
}
