import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { sistemIslemi } from "@/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Sağlık kontrolü (Docker HEALTHCHECK, Uptime Kuma vb. izleme için) */
export async function GET() {
  const bas = Date.now();
  try {
    await sistemIslemi((tx) => tx.execute(sql`select 1`));
    return NextResponse.json({ durum: "ok", veritabani: "ok", sureMs: Date.now() - bas, zaman: new Date().toISOString() });
  } catch (e) {
    // Bağlantı adresini ve şifreyi asla döndürme; yalnızca hata kodu ve kısa mesaj.
    const neden = (e as { cause?: unknown })?.cause ?? e;
    const hata = neden as { code?: string; message?: string };
    const mesaj = String(hata?.message ?? "bilinmeyen").replace(/postgres(ql)?:\/\/\S+/gi, "[gizli]").slice(0, 200);
    console.error("[saglik] veritabanı erişilemiyor:", hata?.code ?? "", mesaj);
    return NextResponse.json({ durum: "hata", veritabani: "erisilemiyor", kod: hata?.code ?? null, mesaj }, { status: 503 });
  }
}
