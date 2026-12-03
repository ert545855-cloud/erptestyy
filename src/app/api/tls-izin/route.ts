import { NextResponse, type NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { sistemIslemi } from "@/db";
import { firmalar } from "@/db/schema";
import { dogrulanmisMagaza, satinAlinanAlaniDogrula } from "./magaza";
import { env } from "@/lib/env";

export const runtime = "nodejs";

/**
 * Caddy on-demand TLS izni: yalnızca kayıtlı firma alt alan adları (ve admin/www) için
 * sertifika alınır; böylece rastgele alt alanlarla sertifika kotası tüketilemez.
 */
export async function GET(req: NextRequest) {
  const alan = (req.nextUrl.searchParams.get("domain") ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!/^[a-z0-9.-]{1,253}$/.test(alan) || alan.includes(".."))
    return new NextResponse("hayır", { status: 403 });
  const kok = env().ROOT_DOMAIN.split(":")[0]!.toLowerCase();
  if (alan === kok || alan === `www.${kok}` || alan === `admin.${kok}`) return new NextResponse("ok");
  if (!alan.endsWith(`.${kok}`)) {
    const slug = await dogrulanmisMagaza(alan);
    return slug || await satinAlinanAlaniDogrula(alan) ? new NextResponse("ok") : new NextResponse("hayır", { status: 403 });
  }
  const alt = alan.slice(0, -(kok.length + 1));
  const var_ = await sistemIslemi((tx) =>
    tx.select({ id: firmalar.id }).from(firmalar).where(sql`lower(${firmalar.altAlanAdi}) = ${alt} and ${firmalar.durum} = 'aktif' and ${firmalar.deletedAt} is null`).limit(1),
  );
  return var_.length ? new NextResponse("ok") : new NextResponse("hayır", { status: 403 });
}
