import { NextResponse, type NextRequest } from "next/server";
import { headers } from "next/headers";
import ExcelJS from "exceljs";
import { getTableColumns, type Table } from "drizzle-orm";
import {
  belgeler,
  belgeSatirlari,
  cariHareketler,
  cariler,
  depolar,
  kasaHareketleri,
  kasaHesaplari,
  kategoriler,
  stokHareketleri,
  tahsilatOdemeler,
  urunler,
} from "@/db/schema";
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

  const tablolar: [string, Table][] = [
    ["Ürünler", urunler],
    ["Kategoriler", kategoriler],
    ["Depolar", depolar],
    ["Stok hareketleri", stokHareketleri],
    ["Cariler", cariler],
    ["Cari hareketler", cariHareketler],
    ["Tahsilat-Ödemeler", tahsilatOdemeler],
    ["Belgeler", belgeler],
    ["Belge satırları", belgeSatirlari],
    ["Kasa hesapları", kasaHesaplari],
    ["Kasa hareketleri", kasaHareketleri],
  ];

  const wb = new ExcelJS.Workbook();
  wb.creator = "ERP KVKK dışa aktarma";
  await kiraciOku(k, async (tx) => {
    for (const [ad, t] of tablolar) {
      const sutunlar = Object.values(getTableColumns(t)).map((c) => c.name);
      const satirlar = (await tx.select().from(t).limit(200_000)) as Record<string, unknown>[];
      const ws = wb.addWorksheet(ad);
      ws.addRow(sutunlar).font = { bold: true };
      const anahtarlar = Object.keys(getTableColumns(t));
      for (const r of satirlar) {
        ws.addRow(anahtarlar.map((a) => {
          const v = r[a];
          if (v instanceof Date) return v;
          if (v !== null && typeof v === "object") return JSON.stringify(v);
          return v as string | number | boolean | null;
        }));
      }
    }
  });
  const b = Buffer.from(await wb.xlsx.writeBuffer());
  return new NextResponse(new Uint8Array(b), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${slug}-tum-veriler-${bugunIso()}.xlsx"`,
      "cache-control": "private, no-store",
    },
  });
}
