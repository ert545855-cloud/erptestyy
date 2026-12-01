import "server-only";
import ExcelJS from "exceljs";
import type { TabloSutunu } from "./pdf";
import { KullaniciHatasi } from "./islem";

type Sayfa = { baslik: string; sutunlar: TabloSutunu[]; satirlar: Record<string, unknown>[]; not?: string };

function sayfaEkle(wb: ExcelJS.Workbook, p: Sayfa) {
  const ws = wb.addWorksheet(p.baslik.slice(0, 31).replace(/[\\/*?:[\]]/g, " "));
  ws.columns = p.sutunlar.map((s) => ({
    header: s.baslik,
    key: s.anahtar,
    width: Math.max(12, s.baslik.length + 4),
    style:
      s.tip === "para"
        ? { numFmt: '#,##0.00 "₺"' }
        : s.tip === "tarih"
          ? { numFmt: "dd.mm.yyyy" }
          : s.tip === "miktar"
            ? { numFmt: "#,##0.###" }
            : {},
  }));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  for (const r of p.satirlar) {
    const satir: Record<string, unknown> = {};
    for (const s of p.sutunlar) {
      const v = r[s.anahtar];
      if (s.tip === "para") satir[s.anahtar] = v === null || v === undefined ? null : Number(v) / 100;
      else if (s.tip === "miktar") satir[s.anahtar] = v === null || v === undefined ? null : Number(v);
      else if (s.tip === "tarih") satir[s.anahtar] = v ? new Date(typeof v === "string" && v.length === 10 ? `${v}T00:00:00` : (v as string)) : null;
      else satir[s.anahtar] = v ?? "";
    }
    ws.addRow(satir);
  }
  if (p.sutunlar.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: p.sutunlar.length } };
  if (p.not) {
    ws.addRow({});
    ws.addRow({ [p.sutunlar[0]!.anahtar]: p.not }).font = { italic: true, color: { argb: "FF666666" } };
  }
}

export async function tabloExcel(p: Sayfa): Promise<Buffer> {
  return cokluTabloExcel([p]);
}

/** Birden çok sayfalı Excel çalışma kitabı (ör. mali müşavir ay sonu paketi) */
export async function cokluTabloExcel(sayfalar: Sayfa[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "ERP";
  wb.created = new Date();
  for (const s of sayfalar) sayfaEkle(wb, s);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/**
 * Resim, grafik ve şekiller (drawing) çıkarılmış xlsx. exceljs grafikli/şekilli dosyalarda
 * "Cannot read properties of undefined (reading 'anchors')" ile çöküyor; veri okumak için çizimlere gerek yok.
 */
async function cizimsiz(dosya: ArrayBuffer): Promise<ArrayBuffer> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(dosya);
  for (const ad of Object.keys(zip.files)) {
    if (/^xl\/(drawings|charts|media)\//.test(ad)) zip.remove(ad);
    else if (/^xl\/worksheets\/_rels\/.+\.rels$/.test(ad)) {
      const xml = await zip.file(ad)!.async("string");
      zip.file(ad, xml.replace(/<Relationship\b[^>]*Type="[^"]*\/(drawing|vmlDrawing|image|chart)"[^>]*\/>/g, ""));
    } else if (/^xl\/worksheets\/[^/]+\.xml$/.test(ad)) {
      const xml = await zip.file(ad)!.async("string");
      zip.file(ad, xml.replace(/<(drawing|legacyDrawing|legacyDrawingHF|picture)\b[^>]*\/>/g, ""));
    } else if (ad === "[Content_Types].xml") {
      const xml = await zip.file(ad)!.async("string");
      zip.file(ad, xml.replace(/<Override\b[^>]*PartName="\/xl\/(drawings|charts)\/[^"]*"[^>]*\/>/g, ""));
    }
  }
  return zip.generateAsync({ type: "arraybuffer" });
}

/** Excel dosyasındaki ilk sayfayı başlık satırına göre nesne dizisine çevirir */
export async function excelOku(dosya: ArrayBuffer, enFazla = 10_000): Promise<Record<string, string>[]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(dosya);
  } catch {
    // Grafik/resim içeren dosyalar: çizimleri ayıklayıp yeniden dene
    let temiz: ArrayBuffer;
    try {
      temiz = await cizimsiz(dosya);
    } catch {
      throw new KullaniciHatasi("Dosya okunamadı. Excel'de açıp “Farklı kaydet → Excel Çalışma Kitabı (.xlsx)” ile kaydedip tekrar deneyin.");
    }
    try {
      await wb.xlsx.load(temiz);
    } catch {
      throw new KullaniciHatasi("Dosya okunamadı. Excel'de açıp “Farklı kaydet → Excel Çalışma Kitabı (.xlsx)” ile kaydedip tekrar deneyin.");
    }
  }
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const basliklar: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => {
    basliklar[i] = String(c.text ?? "").trim();
  });
  const sonuc: Record<string, string>[] = [];
  ws.eachRow((row, no) => {
    if (no === 1 || sonuc.length >= enFazla) return;
    const o: Record<string, string> = {};
    let dolu = false;
    row.eachCell({ includeEmpty: true }, (c, i) => {
      const b = basliklar[i];
      if (!b) return;
      const t = String(c.text ?? "").trim();
      if (t) dolu = true;
      o[b] = t;
    });
    if (dolu) sonuc.push(o);
  });
  return sonuc;
}

export async function sablonExcel(basliklar: string[], ornek: (string | number)[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Ürünler");
  ws.addRow(basliklar).font = { bold: true };
  ws.addRow(ornek);
  ws.columns.forEach((c) => (c.width = 18));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
