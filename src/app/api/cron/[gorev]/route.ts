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
import { arizaGorevleri } from "@/modules/ariza/servis";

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
 *  /api/cron/izleme  → 5 dakikada bir: eklentilerin periyodik görevleri (site izleme, e-ticaret senkronu), arıza modülü
 *                      (bakım iş emirleri, SLA uyarıları) + e-posta kuyruğu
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

  if (gorev === "izleme") {
    const isler = await sistemIslemi((tx) =>
      tx
        .select({ firmaId: firmalar.id, slug: firmalar.altAlanAdi, kod: firmaEklentileri.eklentiKod, ayarlar: firmaEklentileri.ayarlar })
        .from(firmaEklentileri)
        .innerJoin(firmalar, eq(firmalar.id, firmaEklentileri.firmaId))
        .where(and(eq(firmaEklentileri.aktif, true), eq(firmalar.durum, "aktif"), isNull(firmalar.deletedAt))),
    );
    const bas = Date.now();
    let calisan = 0;
    const hatalar: string[] = [];
    // Aynı anda 4 firma; toplam süre 4 dakikayı geçerse kalanlar bir sonraki tura kalır
    const kuyruk = isler.filter((is) => eklentiHaritasi.get(is.kod)?.periyodik);
    let i = 0;
    await Promise.all(
      Array.from({ length: Math.min(4, kuyruk.length) }, async () => {
        while (i < kuyruk.length && Date.now() - bas < 240_000) {
          const is = kuyruk[i++]!;
          try {
            await eklentiHaritasi.get(is.kod)!.periyodik!({
              firmaId: is.firmaId,
              kullaniciId: null,
              ayarlar: is.ayarlar,
              adres: (y = "/") => firmaAdresi(is.slug, y),
              vt: (fn) => kiraciIslemi({ firmaId: is.firmaId, kullaniciId: null }, fn),
            });
            calisan++;
          } catch (e) {
            hatalar.push(`${is.slug}/${is.kod}: ${(e as Error).message}`);
          }
        }
      }),
    );
    // Arıza modülü: vadesi gelen bakım iş emirleri ve süresi aşılan kayıtlar
    const ariza = await sistemIslemi(async (tx) => {
      const r = await tx.execute<{ firma_id: string }>(sql`
        SELECT DISTINCT x.firma_id FROM (
          SELECT firma_id FROM erp.bakim_planlari WHERE aktif AND sonraki_tarih - make_interval(days => once_gun) <= now()
          UNION
          SELECT firma_id FROM erp.arizalar
           WHERE durum IN ('acik','atandi','islemde','beklemede') AND sla_hedef_at <= now() AND sla_uyari_at IS NULL AND deleted_at IS NULL
        ) x
        JOIN erp.firmalar f ON f.id = x.firma_id AND f.durum = 'aktif' AND f.deleted_at IS NULL
        JOIN erp.firma_ayarlari a ON a.firma_id = x.firma_id AND (a.moduller IS NULL OR 'ariza' = ANY (a.moduller))
      `);
      return [...r].map((x) => x.firma_id);
    })
      .then(arizaGorevleri)
      .catch((e) => ({ hata: (e as Error).message }));
    const eposta = await kuyruguIsle(100);
    return NextResponse.json({ eklentiGorevleri: calisan, ariza, eposta, hatalar, sureMs: Date.now() - bas });
  }

  return NextResponse.json({ hata: "Bilinmeyen görev" }, { status: 404 });
}
