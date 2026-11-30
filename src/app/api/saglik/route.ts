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
  } catch {
    return NextResponse.json({ durum: "hata", veritabani: "erisilemiyor" }, { status: 503 });
  }
}
