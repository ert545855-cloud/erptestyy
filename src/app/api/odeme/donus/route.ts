import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { kiraciIslemi, sistemIslemi } from "@/db";
import { odemeLinkleri } from "@/db/schema";
import { env } from "@/lib/env";
import { hesapGetir, kimlikCoz } from "@/modules/baglanti/servis";
import { odemeSonucu } from "@/modules/baglanti/servisler/iyzico";
import { anahtarOzeti, odemeyiIsle } from "@/modules/tahsilat/servis";
import { bildirimGonder } from "@/eklentiler/ortak";
import { tl } from "@/lib/para";

export const runtime = "nodejs";

/**
 * iyzico ödeme formu dönüşü (POST, form: token). Dönüşteki veriye güvenilmez: sonuç iyzico'dan firmanın kendi
 * anahtarıyla sorgulanır; sepet kimliği, tutar ve token bağlantıyla eşleşmezse tahsilat yazılmaz.
 */
export async function POST(req: NextRequest) {
  const anahtar = req.nextUrl.searchParams.get("l") ?? "";
  const sayfa = (sonuc: string) => NextResponse.redirect(`${env().APP_URL.replace(/\/$/, "")}/odeme/${encodeURIComponent(anahtar)}?sonuc=${sonuc}`, 303);
  if (!/^[A-Za-z0-9_-]{32}$/.test(anahtar)) return NextResponse.json({ hata: "Geçersiz istek" }, { status: 400 });
  const fd = await req.formData().catch(() => null);
  const token = String(fd?.get("token") ?? "");
  if (!token || token.length > 200) return sayfa("hata");

  const link = await sistemIslemi(async (tx) => {
    const [l] = await tx.select().from(odemeLinkleri).where(eq(odemeLinkleri.anahtarOzeti, anahtarOzeti(anahtar)));
    return l ?? null;
  });
  if (!link || link.saglayiciToken !== token) return sayfa("hata");
  if (link.durum === "odendi") return sayfa("basarili");

  const vt = <T,>(fn: Parameters<typeof kiraciIslemi<T>>[1]) => kiraciIslemi<T>({ firmaId: link.firmaId, kullaniciId: link.kullaniciId }, fn);
  try {
    const hesap = await vt((tx) => hesapGetir(tx, "iyzico"));
    if (!hesap) return sayfa("hata");
    const s = await odemeSonucu(kimlikCoz(hesap), token, link.id);
    if (!s.basarili || s.sepetId !== link.id || s.tutarKurus !== link.tutarKurus || s.paraBirimi !== "TRY") return sayfa("hata");
    const r = await vt((tx) => odemeyiIsle(tx, link.id, s.odemeId));
    if (r === "islendi") {
      await vt((tx) =>
        bildirimGonder(tx, link.firmaId, { baslik: `Online ödeme alındı: ${tl(link.tutarKurus)}`, mesaj: "Tutar müşterinin carisine kredi kartı tahsilatı olarak işlendi.", baglanti: `/cariler/${link.cariId}` }),
      ).catch(() => undefined);
    }
    return sayfa("basarili");
  } catch (e) {
    console.error("[odeme] dönüş hatası:", (e as Error).message);
    return sayfa("hata");
  }
}
