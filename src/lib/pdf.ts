import "server-only";
import { createRequire } from "node:module";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { tutarYazi, miktarYazi } from "./para";
import { tarihYazi } from "./tarih";

const require_ = createRequire(import.meta.url);

type PdfMake = {
  addFonts: (f: unknown) => void;
  setUrlAccessPolicy: (cb: (url: string) => boolean) => void;
  setLocalAccessPolicy: (cb: (path: string) => boolean) => void;
  createPdf: (d: TDocumentDefinitions) => { getBuffer: () => Promise<Buffer> };
};

let pm: PdfMake | null = null;
function pdfmake(): PdfMake {
  if (pm) return pm;
  pm = require_("pdfmake") as PdfMake;
  // Roboto: Türkçe karakterleri (ğ, ş, ı, İ) ve ₺ simgesini destekler
  pm.addFonts(require_("pdfmake/fonts/Roboto"));
  pm.setUrlAccessPolicy(() => false); // uzak kaynak indirme yok (SSRF koruması)
  pm.setLocalAccessPolicy((p) => p.includes("pdfmake"));
  return pm;
}

export async function pdfOlustur(doc: TDocumentDefinitions): Promise<Buffer> {
  return pdfmake()
    .createPdf({
      pageSize: "A4",
      pageMargins: [36, 40, 36, 40],
      defaultStyle: { font: "Roboto", fontSize: 9 },
      ...doc,
    })
    .getBuffer();
}

/* ----------------------------- Genel tablo ----------------------------- */

export type TabloSutunu = { baslik: string; anahtar: string; tip?: "metin" | "para" | "miktar" | "tarih"; genislik?: number | "*" | "auto" };

export async function tabloPdf(p: {
  baslik: string;
  altBaslik?: string;
  firma: string;
  sutunlar: TabloSutunu[];
  satirlar: Record<string, unknown>[];
}): Promise<Buffer> {
  const hucre = (s: TabloSutunu, v: unknown): Content => {
    if (v === null || v === undefined) return { text: "" };
    if (s.tip === "para") return { text: tutarYazi(Number(v)), alignment: "right" as const };
    if (s.tip === "miktar") return { text: miktarYazi(String(v)), alignment: "right" as const };
    if (s.tip === "tarih") return { text: tarihYazi(v as string | Date) };
    return { text: String(v) };
  };
  return pdfOlustur({
    pageOrientation: p.sutunlar.length > 6 ? "landscape" : "portrait",
    info: { title: p.baslik },
    header: (sayfa, toplam) => ({
      columns: [
        { text: p.firma, bold: true },
        { text: `${sayfa} / ${toplam}`, alignment: "right", color: "#71717a" },
      ],
      margin: [36, 16, 36, 0],
    }),
    content: [
      { text: p.baslik, fontSize: 14, bold: true, margin: [0, 0, 0, 2] },
      { text: p.altBaslik ?? `Oluşturulma: ${tarihYazi(new Date())}`, color: "#71717a", margin: [0, 0, 0, 10] },
      {
        table: {
          headerRows: 1,
          widths: p.sutunlar.map((s) => s.genislik ?? "auto"),
          body: [
            p.sutunlar.map((s) => ({ text: s.baslik, bold: true, fillColor: "#f4f4f5" })),
            ...p.satirlar.map((r) => p.sutunlar.map((s) => hucre(s, r[s.anahtar]))),
          ],
        },
        layout: "lightHorizontalLines",
      },
    ],
  });
}

/* ------------------------------- Fatura ------------------------------- */

export type BelgePdfVerisi = {
  firma: { ad: string; vergiNo?: string | null; vergiDairesi?: string | null; adres?: string | null; telefon?: string | null; eposta?: string | null };
  belge: {
    baslik: string;
    belgeNo: string;
    tarih: string;
    vadeTarihi?: string | null;
    notlar?: string | null;
    araToplamKurus: number;
    iskontoKurus: number;
    kdvToplamKurus: number;
    genelToplamKurus: number;
  };
  cari: { unvan: string; vergiNo?: string | null; tcKimlikNo?: string | null; vergiDairesi?: string | null; adres?: string | null } | null;
  satirlar: {
    aciklama: string;
    miktar: string;
    birim: string;
    birimFiyatKurus: number;
    iskontoYuzdeX100: number;
    kdvOrani: number;
    tutarKurus: number;
  }[];
  anaRenk?: string;
};

export async function belgePdf(v: BelgePdfVerisi): Promise<Buffer> {
  const renk = /^#[0-9a-f]{6}$/i.test(v.anaRenk ?? "") ? v.anaRenk! : "#2563eb";
  const kdvGruplari = new Map<number, number>();
  for (const s of v.satirlar) {
    kdvGruplari.set(s.kdvOrani, (kdvGruplari.get(s.kdvOrani) ?? 0) + Math.round((s.tutarKurus * s.kdvOrani) / 100));
  }
  return pdfOlustur({
    info: { title: `${v.belge.baslik} ${v.belge.belgeNo}` },
    content: [
      {
        columns: [
          [
            { text: v.firma.ad, fontSize: 14, bold: true, color: renk },
            { text: v.firma.adres ?? "", margin: [0, 2, 0, 0] },
            { text: [v.firma.vergiDairesi ? `${v.firma.vergiDairesi} V.D. ` : "", v.firma.vergiNo ? `VKN: ${v.firma.vergiNo}` : ""].join("") },
            { text: [v.firma.telefon, v.firma.eposta].filter(Boolean).join(" · ") },
          ],
          [
            { text: v.belge.baslik.toLocaleUpperCase("tr-TR"), fontSize: 16, bold: true, alignment: "right" as const },
            {
              table: {
                widths: ["*", "auto"],
                body: [
                  ["Belge No", { text: v.belge.belgeNo, bold: true }],
                  ["Tarih", tarihYazi(v.belge.tarih)],
                  ...(v.belge.vadeTarihi ? [["Vade", tarihYazi(v.belge.vadeTarihi)]] : []),
                ],
              },
              layout: "noBorders",
              margin: [80, 6, 0, 0],
            },
          ],
        ],
      },
      { canvas: [{ type: "line", x1: 0, y1: 8, x2: 523, y2: 8, lineWidth: 1.5, lineColor: renk }] },
      v.cari
        ? {
            margin: [0, 12, 0, 12],
            stack: [
              { text: "SAYIN", color: "#71717a", fontSize: 8 },
              { text: v.cari.unvan, bold: true, fontSize: 11 },
              { text: v.cari.adres ?? "" },
              {
                text: [
                  v.cari.vergiDairesi ? `${v.cari.vergiDairesi} V.D. ` : "",
                  v.cari.vergiNo ? `VKN: ${v.cari.vergiNo}` : v.cari.tcKimlikNo ? `TCKN: ${v.cari.tcKimlikNo}` : "",
                ].join(""),
              },
            ],
          }
        : { text: "", margin: [0, 8] },
      {
        table: {
          headerRows: 1,
          widths: [14, "*", 44, 34, 56, 30, 28, 62],
          body: [
            ["#", "Açıklama", "Miktar", "Birim", "Birim Fiyat", "İsk.%", "KDV%", "Tutar"].map((t, i) => ({
              text: t,
              bold: true,
              color: "#ffffff",
              fillColor: renk,
              alignment: i >= 2 ? "right" : "left",
            })),
            ...v.satirlar.map((s, i) => [
              String(i + 1),
              s.aciklama,
              { text: miktarYazi(s.miktar), alignment: "right" as const },
              { text: s.birim, alignment: "right" as const },
              { text: tutarYazi(s.birimFiyatKurus), alignment: "right" as const },
              { text: s.iskontoYuzdeX100 ? (s.iskontoYuzdeX100 / 100).toLocaleString("tr-TR") : "", alignment: "right" as const },
              { text: String(s.kdvOrani), alignment: "right" as const },
              { text: tutarYazi(s.tutarKurus), alignment: "right" as const },
            ]),
          ],
        },
        layout: "lightHorizontalLines",
      },
      {
        margin: [0, 12, 0, 0],
        columns: [
          { width: "*", text: v.belge.notlar ? [{ text: "Notlar\n", bold: true }, v.belge.notlar] : "" },
          {
            width: 220,
            table: {
              widths: ["*", "auto"],
              body: [
                ["Ara Toplam", { text: `${tutarYazi(v.belge.araToplamKurus)} ₺`, alignment: "right" as const }],
                ...(v.belge.iskontoKurus ? [["İskonto", { text: `-${tutarYazi(v.belge.iskontoKurus)} ₺`, alignment: "right" as const }]] : []),
                ...[...kdvGruplari.entries()]
                  .filter(([o]) => o > 0)
                  .map(([o, t]) => [`KDV (%${o})`, { text: `${tutarYazi(t)} ₺`, alignment: "right" as const }]),
                [
                  { text: "GENEL TOPLAM", bold: true },
                  { text: `${tutarYazi(v.belge.genelToplamKurus)} ₺`, bold: true, alignment: "right" as const, fontSize: 11 },
                ],
              ],
            },
            layout: "lightHorizontalLines",
          },
        ],
      },
      { text: "Bu belge e-fatura değildir; bilgi amaçlıdır.", color: "#a1a1aa", fontSize: 7, margin: [0, 24, 0, 0] },
    ],
  });
}

/* --------------------------- Barkod etiketleri --------------------------- */

/** EAN-13 kontrol hanesi doğru mu? (değilse Code128 basılır) */
export function ean13Gecerli(kod: string): boolean {
  if (!/^\d{13}$/.test(kod)) return false;
  const d = kod.split("").map(Number);
  const t = d.slice(0, 12).reduce((a, n, i) => a + n * (i % 2 ? 3 : 1), 0);
  return (10 - (t % 10)) % 10 === d[12];
}

export async function etiketPdf(
  urunler: { ad: string; stokKodu: string; barkod: string | null; fiyatKurus: number }[],
  adet: number,
): Promise<Buffer> {
  const bwip = require_("bwip-js") as {
    toBuffer: (o: Record<string, unknown>) => Promise<Buffer>;
  };
  const hucreler: Content[] = [];
  for (const u of urunler) {
    const kod = u.barkod ?? u.stokKodu;
    const ean13 = ean13Gecerli(kod);
    const png = await bwip.toBuffer({
      bcid: ean13 ? "ean13" : "code128",
      text: kod,
      scale: 2,
      height: 10,
      includetext: true,
      textxalign: "center",
    });
    const resim = `data:image/png;base64,${png.toString("base64")}`;
    // pdfmake yerleşim sırasında nesneleri değiştirir: her hücre için YENİ nesne üretilmeli
    const etiket = (): Content => ({
      stack: [
        { text: u.ad, bold: true, fontSize: 8 },
        { image: resim, width: 130, margin: [0, 3, 0, 3] },
        { text: `${tutarYazi(u.fiyatKurus)} ₺`, fontSize: 12, bold: true },
      ],
      alignment: "center",
      margin: [4, 8, 4, 8],
    });
    for (let i = 0; i < adet; i++) hucreler.push(etiket());
  }
  // A4 üzerinde 3 sütunlu etiket ızgarası
  const satirlar: Content[][] = [];
  for (let i = 0; i < hucreler.length; i += 3) {
    const s = hucreler.slice(i, i + 3);
    while (s.length < 3) s.push({ text: "" });
    satirlar.push(s);
  }
  return pdfOlustur({
    pageMargins: [20, 20, 20, 20],
    content: satirlar.length
      ? [{ table: { widths: ["*", "*", "*"], dontBreakRows: true, body: satirlar }, layout: { hLineColor: "#e4e4e7", vLineColor: "#e4e4e7" } }]
      : [{ text: "Etiket yok" }],
  });
}
