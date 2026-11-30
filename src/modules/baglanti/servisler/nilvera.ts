import "server-only";
import { z } from "zod";
import { istek, ServisHatasi, type KimlikDegerleri, type Servis } from "../tanim";

/** Nilvera özel entegratörü: e-Fatura, e-Arşiv. Kimlik: portalda üretilen API anahtarı (Bearer). */
const kok = (k: KimlikDegerleri) => (k.ortam === "test" ? "https://apitest.nilvera.com" : "https://api.nilvera.com");
const yetki = (k: KimlikDegerleri) => ({ Authorization: `Bearer ${k.anahtar}` });

function hata(r: { durum: number; metin: string }): never {
  if (r.durum === 401 || r.durum === 403) throw new ServisHatasi("Nilvera API anahtarı geçersiz ya da bu işlem için yetkisi yok.");
  let m = r.metin.slice(0, 400);
  try {
    const v = JSON.parse(r.metin) as { Message?: string; message?: string; Errors?: { Description?: string; Detail?: string }[]; errors?: Record<string, string[]> };
    m =
      v.Errors?.map((e) => e.Description ?? e.Detail).filter(Boolean).join("; ") ||
      (v.errors ? Object.values(v.errors).flat().join("; ") : "") ||
      v.Message ||
      v.message ||
      m;
  } catch {
    /* düz metin */
  }
  throw new ServisHatasi(`Nilvera faturayı kabul etmedi${r.durum === 409 ? " (bu fatura daha önce gönderilmiş)" : ""}: ${m}`);
}

/**
 * Alıcı e-Fatura mükellefi mi? Mükellefse posta kutusu etiketini (urn:mail:…) döndürür, değilse null.
 */
export async function mukellefSorgula(k: KimlikDegerleri, vergiNo: string): Promise<{ mukellef: boolean; etiket: string | null; unvan: string | null }> {
  const r = await istek("Nilvera", `${kok(k)}/general/GlobalCompany/Check/TaxNumber/${encodeURIComponent(vergiNo)}?globalUserType=Invoice`, { headers: yetki(k) });
  if (r.durum === 404 || r.durum === 204) return { mukellef: false, etiket: null, unvan: null };
  if (r.durum >= 300) hata(r);
  const liste = (r.metin ? (JSON.parse(r.metin) as { Name?: string | null; Title?: string | null; Type?: string | null; DocumentType?: string | null }[]) : []) ?? [];
  if (!Array.isArray(liste) || liste.length === 0) return { mukellef: false, etiket: null, unvan: null };
  // Posta kutusu (PK) etiketi tercih edilir
  const pk = liste.find((x) => /PK/i.test(x.Type ?? "") && x.Name?.startsWith("urn:")) ?? liste.find((x) => x.Name?.startsWith("urn:"));
  return { mukellef: true, etiket: pk?.Name ?? null, unvan: liste[0]?.Title ?? null };
}

export type NilveraYaniti = { uuid: string; belgeNo: string | null };

/** e-Arşiv faturası gönderir (ArchiveInvoice modeli) */
export async function earsivGonder(k: KimlikDegerleri, fatura: Record<string, unknown>): Promise<NilveraYaniti> {
  const r = await istek("Nilvera", `${kok(k)}/earchive/Send/Model`, { method: "POST", headers: yetki(k), govde: { ArchiveInvoice: fatura }, zamanAsimi: 45_000 });
  if (r.durum >= 300) hata(r);
  const v = r.json() as { UUID: string; InvoiceNumber?: string | null };
  return { uuid: v.UUID, belgeNo: v.InvoiceNumber ?? null };
}

/** e-Fatura gönderir (EInvoice modeli, alıcı posta kutusu etiketiyle) */
export async function efaturaGonder(k: KimlikDegerleri, fatura: Record<string, unknown>, etiket: string | null): Promise<NilveraYaniti> {
  const r = await istek("Nilvera", `${kok(k)}/einvoice/Send/Model`, {
    method: "POST",
    headers: yetki(k),
    govde: { EInvoice: fatura, ...(etiket ? { CustomerAlias: etiket } : {}) },
    zamanAsimi: 45_000,
  });
  if (r.durum >= 300) hata(r);
  const v = r.json() as { UUID: string; InvoiceNumber?: string | null };
  return { uuid: v.UUID, belgeNo: v.InvoiceNumber ?? null };
}

/** Gönderilmiş faturanın PDF'i */
export async function ebelgePdf(k: KimlikDegerleri, tur: "efatura" | "earsiv", uuid: string): Promise<Buffer> {
  const url = tur === "earsiv" ? `${kok(k)}/earchive/Invoices/${uuid}/pdf` : `${kok(k)}/einvoice/Sale/${uuid}/pdf`;
  const kontrol = new AbortController();
  const z = setTimeout(() => kontrol.abort(), 30_000);
  try {
    const r = await fetch(url, { headers: { ...yetki(k), Accept: "application/pdf, application/json" }, redirect: "error", signal: kontrol.signal });
    if (!r.ok) hata({ durum: r.status, metin: await r.text() });
    const b = Buffer.from(await r.arrayBuffer());
    if (b.subarray(0, 4).toString() === "%PDF") return b;
    // Bazı uçlar PDF'i base64 metin (JSON dizesi) olarak döndürür
    const metin = b.toString("utf8").trim().replace(/^"|"$/g, "");
    const cozulmus = Buffer.from(metin, "base64");
    if (cozulmus.subarray(0, 4).toString() === "%PDF") return cozulmus;
    throw new ServisHatasi("Nilvera PDF döndürmedi.");
  } catch (e) {
    if (e instanceof ServisHatasi) throw e;
    throw new ServisHatasi("Nilvera'dan PDF alınamadı.");
  } finally {
    clearTimeout(z);
  }
}

export const nilveraServisi: Servis = {
  tur: "nilvera",
  eklenti: "efatura",
  ad: "Nilvera e-Fatura / e-Arşiv",
  aciklama: "Onaylanan satış faturaları Nilvera üzerinden GİB'e gider: alıcı e-Fatura mükellefiyse e-Fatura, değilse e-Arşiv.",
  yardim: [
    "Nilvera portalına girin (portal.nilvera.com) → Ayarlar → API anahtarları → Yeni API anahtarı oluşturun.",
    "Önce Test ortamında deneyin (test anahtarı apitest.nilvera.com için ayrı üretilir), sonra Canlı'ya geçin.",
    "Fatura serisi (ör. EAR), Nilvera'da e-Arşiv ve e-Fatura için tanımladığınız seri önekidir; boş bırakılırsa varsayılan seri kullanılır.",
  ],
  alanlar: [
    { ad: "ortam", etiket: "Ortam", tip: "secim", acik: true, secenekler: [{ deger: "canli", etiket: "Canlı" }, { deger: "test", etiket: "Test (apitest)" }] },
    { ad: "anahtar", etiket: "API anahtarı", tip: "gizli" },
    { ad: "earsivSeri", etiket: "e-Arşiv serisi", tip: "metin", acik: true, istegeBagli: true, ipucu: "EAR" },
    { ad: "efaturaSeri", etiket: "e-Fatura serisi", tip: "metin", acik: true, istegeBagli: true, ipucu: "EFT" },
    { ad: "il", etiket: "Firma ili (faturada)", tip: "metin", acik: true, ipucu: "İstanbul" },
    { ad: "ilce", etiket: "Firma ilçesi", tip: "metin", acik: true, ipucu: "Kadıköy" },
  ],
  kimlikSemasi: z.object({
    ortam: z.enum(["canli", "test"]).default("canli"),
    anahtar: z.string().trim().min(20, "API anahtarını girin").max(2000),
    earsivSeri: z.string().trim().toUpperCase().regex(/^([A-Z0-9]{3})?$/, "Seri 3 harf/rakamdır").default(""),
    efaturaSeri: z.string().trim().toUpperCase().regex(/^([A-Z0-9]{3})?$/, "Seri 3 harf/rakamdır").default(""),
    il: z.string().trim().min(2, "Firma ilini girin").max(50),
    ilce: z.string().trim().min(2, "Firma ilçesini girin").max(50),
  }),
  async baglantiTesti(k) {
    const r = await istek("Nilvera", `${kok(k)}/general/Company`, { headers: yetki(k) });
    if (r.durum === 401 || r.durum === 403) hata(r);
    let unvan: string | null = null;
    let vkn: string | null = null;
    if (r.durum < 300) {
      try {
        const v = r.json() as { Name?: string; Title?: string; TaxNumber?: string };
        unvan = v.Name ?? v.Title ?? null;
        vkn = v.TaxNumber ?? null;
      } catch {
        /* */
      }
    }
    return { bilgi: `${k.ortam === "test" ? "Test ortamı" : "Canlı"}${unvan ? ` · ${unvan}` : ""}${vkn ? ` · VKN ${vkn}` : ""}`, ayarlar: { unvan, vkn } };
  },
};
