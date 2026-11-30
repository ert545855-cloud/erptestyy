import { NextResponse, type NextRequest } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { kiraciIslemi, sistemIslemi } from "@/db";
import { eticaretMagazalari, firmaEklentileri, firmalar } from "@/db/schema";
import { coz } from "@/lib/sifreleme";
import { siparisIsle, stokGonder, type Vt } from "@/modules/eticaret/cekirdek";
import { wooCommerceKanali, wooSiparisi } from "@/modules/eticaret/kanallar/woocommerce";
import type { WooSiparis } from "@/modules/eticaret/kanallar/woo-istemci";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * WooCommerce webhook'u (Sipariş oluşturuldu / güncellendi). Adres mağazaya özeldir; gövde mağazanın
 * webhook gizli anahtarıyla HMAC-SHA256 imzalanır (X-WC-Webhook-Signature, base64) ve doğrulanmadan işlenmez.
 * Kiracıyı yalnız mağaza kimliğinden bulmak için sistem işlemi kullanılır; işin kendisi kiracı bağlamında (RLS) yapılır.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ magaza: string }> }) {
  const { magaza } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(magaza)) return NextResponse.json({ hata: "Bulunamadı" }, { status: 404 });
  const govde = await req.text();
  if (govde.length > 2_000_000) return NextResponse.json({ hata: "Çok büyük" }, { status: 413 });

  const [m] = await sistemIslemi((tx) =>
    tx
      .select({ magaza: eticaretMagazalari })
      .from(eticaretMagazalari)
      .innerJoin(firmalar, eq(firmalar.id, eticaretMagazalari.firmaId))
      .innerJoin(firmaEklentileri, and(eq(firmaEklentileri.firmaId, firmalar.id), eq(firmaEklentileri.eklentiKod, "woocommerce"), eq(firmaEklentileri.aktif, true)))
      .where(and(eq(eticaretMagazalari.id, magaza), eq(eticaretMagazalari.platform, "woocommerce"), isNull(eticaretMagazalari.deletedAt), eq(eticaretMagazalari.aktif, true), eq(firmalar.durum, "aktif"))),
  );
  if (!m) return NextResponse.json({ hata: "Bulunamadı" }, { status: 404 });
  const mg = m.magaza;

  // WooCommerce webhook'u kaydederken önce imzasız bir "ping" (webhook_id=...) gönderir: 200 dönülmeli
  const imza = req.headers.get("x-wc-webhook-signature");
  if (!imza) return NextResponse.json({ ok: true, ping: true });
  const beklenen = createHmac("sha256", coz(mg.webhookGizliSifreli)).update(govde).digest();
  const gelen = Buffer.from(imza, "base64");
  if (gelen.length !== beklenen.length || !timingSafeEqual(gelen, beklenen)) return NextResponse.json({ hata: "İmza geçersiz" }, { status: 401 });

  const konu = req.headers.get("x-wc-webhook-topic") ?? "";
  if (!mg.siparisAl || !konu.startsWith("order.")) return NextResponse.json({ ok: true, atlandi: true });
  let s: WooSiparis;
  try {
    s = JSON.parse(govde) as WooSiparis;
  } catch {
    return NextResponse.json({ hata: "Geçersiz gövde" }, { status: 400 });
  }
  if (!s?.id || !Array.isArray(s.line_items)) return NextResponse.json({ ok: true, atlandi: true });

  const vt: Vt = (fn) => kiraciIslemi({ firmaId: mg.firmaId, kullaniciId: null }, fn);
  try {
    const belgeId = await vt((tx) => siparisIsle(tx, mg, wooSiparisi(s)));
    // Fatura olarak işlendiyse stok düştü: mağazadaki stok da güncellensin
    if (belgeId && mg.stokGonder) await stokGonder(vt, mg, wooCommerceKanali).catch(() => undefined);
    return NextResponse.json({ ok: true, belgeId });
  } catch (e) {
    // 200 dönülür ki Woo tekrar tekrar göndermesin; sipariş 5 dakikalık senkronda yeniden denenir
    console.error("[woocommerce] webhook siparişi işlenemedi:", (e as Error).message);
    return NextResponse.json({ ok: false });
  }
}
