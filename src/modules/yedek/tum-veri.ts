import "server-only";
import ExcelJS from "exceljs";
import { getTableColumns, type Table } from "drizzle-orm";
import type { Tx } from "@/db";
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

const TABLOLAR: [string, Table][] = [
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

/** Firmanın tüm iş verisi tek Excel dosyasında (KVKK dışa aktarımı ve bulut yedeği) */
export async function tumVeriExcel(tx: Tx, olusturan = "SwipeVerse ERP"): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = olusturan;
  for (const [ad, t] of TABLOLAR) {
    const sutunlar = Object.values(getTableColumns(t)).map((c) => c.name);
    const satirlar = (await tx.select().from(t).limit(200_000)) as Record<string, unknown>[];
    const ws = wb.addWorksheet(ad);
    ws.addRow(sutunlar).font = { bold: true };
    const anahtarlar = Object.keys(getTableColumns(t));
    for (const r of satirlar) {
      ws.addRow(
        anahtarlar.map((a) => {
          const v = r[a];
          if (v instanceof Date) return v;
          if (v !== null && typeof v === "object") return JSON.stringify(v);
          return v as string | number | boolean | null;
        }),
      );
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
