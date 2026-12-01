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

/** Hücrenin metni: sayı ve formül sonuçları biçimsiz ham değeriyle, ondalık virgülle (₺ / binlik ayırıcı olmadan) */
function hucreMetni(c: ExcelJS.Cell): string {
  const v = c.value as unknown;
  const sayi = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 1e6) / 1e6).replace(".", ","));
  if (typeof v === "number") return sayi(v);
  if (v && typeof v === "object" && "result" in v && typeof (v as { result: unknown }).result === "number") return sayi((v as { result: number }).result);
  return String(c.text ?? "").trim();
}

/**
 * Excel dosyasındaki ilk sayfayı başlık satırına göre nesne dizisine çevirir. Her satırın Excel'deki
 * satır numarası "__satir" alanındadır. baslikPuani verilirse başlık satırı ilk 20 satır arasında en yüksek
 * puanı alan satırdır (üstte başlık/açıklama satırları olan dosyalar için); verilmezse 1. satırdır.
 */
export async function excelOku(dosya: ArrayBuffer, enFazla = 10_000, baslikPuani?: (hucreler: string[]) => number): Promise<Record<string, string>[]> {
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
  // Veri içeren ilk sayfa (boş kapak sayfalarını atla)
  const ws = wb.worksheets.find((w) => w.actualRowCount > 0) ?? wb.worksheets[0];
  if (!ws) return [];

  const satirMetni = (no: number) => {
    const h: string[] = [];
    ws.getRow(no).eachCell({ includeEmpty: true }, (c, i) => {
      h[i] = String(c.text ?? "").trim();
    });
    return h;
  };
  let baslikNo = 1;
  if (baslikPuani) {
    let enIyi = 0;
    for (let no = 1; no <= Math.min(20, ws.rowCount); no++) {
      const puan = baslikPuani(satirMetni(no).filter(Boolean));
      if (puan > enIyi) {
        enIyi = puan;
        baslikNo = no;
      }
    }
  }
  const basliklar = satirMetni(baslikNo);
  // Aynı başlık iki kez geçerse ikincisi "Başlık (2)" olur
  const gorulen = new Map<string, number>();
  basliklar.forEach((b, i) => {
    if (!b) return;
    const n = (gorulen.get(b) ?? 0) + 1;
    gorulen.set(b, n);
    if (n > 1) basliklar[i] = `${b} (${n})`;
  });

  const sonuc: Record<string, string>[] = [];
  ws.eachRow((row, no) => {
    if (no <= baslikNo || sonuc.length >= enFazla) return;
    const o: Record<string, string> = {};
    let dolu = false;
    row.eachCell({ includeEmpty: true }, (c, i) => {
      const b = basliklar[i];
      if (!b) return;
      const t = hucreMetni(c);
      if (t) dolu = true;
      o[b] = t;
    });
    if (dolu) sonuc.push({ ...o, __satir: String(no) });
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
