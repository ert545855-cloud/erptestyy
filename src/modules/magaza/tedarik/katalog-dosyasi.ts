import { parseString } from "fast-csv";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { z } from "zod";
export const eslemeSemasi = z.object({
  urunAdi: z.string().trim().max(80).optional(),
  gonderim: z.string().trim().max(80).optional(),
  kod: z.string().trim().min(1).max(80),
  fiyat: z.string().trim().min(1).max(80),
  stok: z.string().trim().min(1).max(80),
  satir: z.string().trim().max(80),
  ayrac: z.enum([";", ",", "tab"]),
  doviz: z.enum(["TRY", "EUR", "USD"]),
  kur: z.coerce.number().positive().max(100000),
});
export type Esleme = z.infer<typeof eslemeSemasi>;
export async function katalogIncele(icerik: string, e: Esleme) {
  const metin = icerik.replace(/^\uFEFF/, "").trim();
  const rows: Record<string, unknown>[] = [];
  if (metin.startsWith("<")) {
    if (
      !e.satir ||
      /<!DOCTYPE|<!ENTITY/i.test(metin) ||
      XMLValidator.validate(metin) !== true
    )
      throw new Error("XML biçimini ve ürün etiketini kontrol edin.");
    const xml = new XMLParser({
      processEntities: false,
      parseTagValue: false,
      ignoreAttributes: false,
    }).parse(metin);
    function oku(node: unknown, depth: number) {
      if (depth > 40 || rows.length > 1000)
        throw new Error("XML sınırı aşıldı.");
      if (!node || typeof node !== "object") return;
      for (const [ad, v] of Object.entries(node)) {
        if (ad === e.satir) rows.push(...(Array.isArray(v) ? v : [v]));
        else oku(v, depth + 1);
      }
    }
    oku(xml, 0);
  } else {
    await new Promise<void>((ok, hata) =>
      parseString(metin, {
        headers: true,
        trim: true,
        ignoreEmpty: true,
        delimiter: e.ayrac === "tab" ? "\t" : e.ayrac,
      })
        .on("error", hata)
        .on("data", (r) => rows.push(r))
        .on("end", () => ok()),
    );
  }
  if (!rows.length || rows.length > 1000)
    throw new Error("Dosyada 1–1000 ürün bulunmalıdır.");
  const kodlar = new Set<string>();
  const hatalar: { kod: string; fiyat: string; stok: string; neden: string }[] =
    [];
  const gecerli: {
    ad?: string;
    kod: string;
    stok: number;
    maliyet: number;
    fiyat: string;
  }[] = [];
  rows.forEach((r, i) => {
    const kod = String(r[e.kod] ?? "").trim(),
      fiyat = String(r[e.fiyat] ?? "").trim(),
      stok = String(r[e.stok] ?? "").trim();
    const maliyet = Math.round(
      Number(fiyat.replace(",", ".")) * (e.doviz === "TRY" ? 1 : e.kur) * 100,
    );
    if (
      !kod ||
      kod.length > 120 ||
      kodlar.has(kod) ||
      !/^\d+(?:[.,]\d{1,4})?$/.test(fiyat) ||
      !/^\d+$/.test(stok) ||
      Number(stok) > 1000000 ||
      maliyet > 2147483647
    ) {
      hatalar.push({
        kod,
        fiyat,
        stok,
        neden:
          i +
          1 +
          ". ürünün kodu, fiyatı veya stoğu geçersiz ya da kod tekrar ediyor.",
      });
      return;
    }
    kodlar.add(kod);
    gecerli.push({ ad:e.urunAdi ? String(r[e.urunAdi] ?? "").trim().slice(0,150) : undefined, kod, stok: Number(stok), maliyet, fiyat });
  });
  return { gecerli, hatalar };
}
export async function katalogOku(icerik: string, e: Esleme) {
  const { gecerli, hatalar } = await katalogIncele(icerik, e);
  if (hatalar.length) throw new Error(hatalar[0]!.neden);
  return gecerli.map(({ kod, stok, maliyet }) => ({ kod, stok, maliyet }));
}
