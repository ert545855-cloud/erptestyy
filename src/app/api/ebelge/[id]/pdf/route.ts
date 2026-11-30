import { NextResponse, type NextRequest } from "next/server";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { eBelgeler } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar } from "@/modules/kiraci/baglam";
import { hesapGetir, kimlikCoz } from "@/modules/baglanti/servis";
import { ebelgePdf } from "@/modules/baglanti/servisler/nilvera";

export const runtime = "nodejs";

/** GİB'e iletilmiş e-Fatura / e-Arşiv faturasının resmi PDF'i (Nilvera'dan) */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = z.string().uuid().safeParse((await params).id);
  if (!id.success) return NextResponse.json({ hata: "Geçersiz kimlik" }, { status: 400 });
  const slug = (await headers()).get("x-firma-slug") ?? req.nextUrl.searchParams.get("firma");
  if (!slug) return NextResponse.json({ hata: "Firma belirtilmedi" }, { status: 400 });
  const k = await kiraciGetir(slug);
  if (!izinVar(k, "satis")) return NextResponse.json({ hata: "Yetkiniz yok" }, { status: 403 });
  const v = await kiraciOku(k, async (tx) => {
    const [e] = await tx.select().from(eBelgeler).where(eq(eBelgeler.id, id.data));
    return e && e.durum === "gonderildi" ? { e, h: await hesapGetir(tx, "nilvera") } : null;
  });
  if (!v?.h) return NextResponse.json({ hata: "e-Belge bulunamadı" }, { status: 404 });
  try {
    const pdf = await ebelgePdf(kimlikCoz(v.h), v.e.tur as "efatura" | "earsiv", v.e.uuid);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${v.e.belgeNo ?? v.e.uuid}.pdf"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (e) {
    return NextResponse.json({ hata: (e as Error).message }, { status: 502 });
  }
}
