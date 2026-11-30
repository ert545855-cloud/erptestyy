import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { kiraciIslemi, sistemIslemi } from "@/db";
import { firmaEklentileri, firmalar } from "@/db/schema";
import { env } from "@/lib/env";
import { firmaAdresi } from "@/lib/adresler";
import { kuyruguIsle } from "@/modules/eposta/servis";
import { gunlukAbonelikKontrolu } from "@/modules/abonelik/servis";
import { eklentiHaritasi } from "@/eklentiler/kayit-defteri";

export const runtime = "nodejs";
export const maxDuration = 300;

function yetkili(req: NextRequest): boolean {
  const gizli = env().CRON_SECRET;
  const gelen = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!gizli || !gelen) return false;
  const a = Buffer.from(gizli);
  const b = Buffer.from(gelen);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Zamanlanmış görevler (docker-compose "cron" servisi çağırır):
 *  /api/cron/eposta  → her dakika: e-posta kuyruğu
 *  /api/cron/gunluk  → her gün 20:00: abonelik bakımı + eklentilerin günlük görevleri
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ gorev: string }> }) {
  if (!yetkili(req)) return NextResponse.json({ hata: "Yetkisiz" }, { status: 401 });
  const { gorev } = await params;

  if (gorev === "eposta") return NextResponse.json(await kuyruguIsle(100));

  if (gorev === "gunluk") {
    const abonelik = await gunlukAbonelikKontrolu();
    const isler = await sistemIslemi((tx) =>
      tx
        .select({ firmaId: firmalar.id, slug: firmalar.altAlanAdi, kod: firmaEklentileri.eklentiKod, ayarlar: firmaEklentileri.ayarlar })
        .from(firmaEklentileri)
        .innerJoin(firmalar, eq(firmalar.id, firmaEklentileri.firmaId))
        .where(and(eq(firmaEklentileri.aktif, true), eq(firmalar.durum, "aktif"), isNull(firmalar.deletedAt), sql`true`)),
    );
    let calisan = 0;
    const hatalar: string[] = [];
    for (const is of isler) {
      const tanim = eklentiHaritasi.get(is.kod);
      if (!tanim?.gunluk) continue;
      try {
        await kiraciIslemi({ firmaId: is.firmaId, kullaniciId: null }, (tx) =>
          tanim.gunluk!({ tx, firmaId: is.firmaId, kullaniciId: null, ayarlar: is.ayarlar, adres: (y = "/") => firmaAdresi(is.slug, y) }),
        );
        calisan++;
      } catch (e) {
        hatalar.push(`${is.slug}/${is.kod}: ${(e as Error).message}`);
      }
    }
    return NextResponse.json({ abonelik, eklentiGorevleri: calisan, hatalar });
  }

  return NextResponse.json({ hata: "Bilinmeyen görev" }, { status: 404 });
}
