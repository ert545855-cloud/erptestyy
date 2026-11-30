import "server-only";
import { XMLParser } from "fast-xml-parser";
import { KanalHatasi } from "../kanal";

/**
 * Küçük WCF (SOAP 1.1) istemcisi. Servisin ?singleWsdl çıktısından operasyonların parametre adlarını,
 * veri sözleşmesi ad alanlarını ve alan SIRASINI okur (DataContractSerializer sırasız alanları yok sayar);
 * isteği buna göre kurar. WSDL süreç içinde önbelleğe alınır.
 */

type Alan = { ad: string; tip: string };
type Tip = { ad: string; ns: string; alanlar: Alan[]; taban?: string };
type Islem = { soapAction: string; parametreler: Alan[]; ns: string };
export type Wsdl = { tipler: Map<string, Tip>; islemler: Map<string, Islem> };

const ayristirici = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", removeNSPrefix: true, isArray: (ad) => ["schema", "element", "complexType", "operation", "import"].includes(ad) });
const yerel = (s: string | undefined) => String(s ?? "").replace(/^[^:]*:/, "");
type Dugum = Record<string, unknown>;
const dizi = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : v == null ? [] : [v as T]);

export function wsdlCoz(xml: string): Wsdl {
  const kok = ayristirici.parse(xml) as Dugum;
  const tanim = kok.definitions as Dugum | undefined;
  if (!tanim) throw new KanalHatasi("Servis tanımı (WSDL) okunamadı.");
  const tipler = new Map<string, Tip>();
  const ogeler = new Map<string, { ns: string; alanlar: Alan[] }>();
  for (const sema of dizi<Dugum>((tanim.types as Dugum | undefined)?.schema)) {
    const ns = String(sema["@targetNamespace"] ?? "");
    const tipOku = (ad: string, ct: Dugum): Tip => {
      const cc = ct.complexContent as Dugum | undefined;
      const ext = cc?.extension as Dugum | undefined;
      const sira = (ext?.sequence ?? ct.sequence) as Dugum | undefined;
      return { ad, ns, taban: ext ? yerel(ext["@base"] as string) : undefined, alanlar: dizi<Dugum>(sira?.element).map((e) => ({ ad: String(e["@name"]), tip: yerel(e["@type"] as string) })) };
    };
    for (const ct of dizi<Dugum>(sema.complexType)) {
      const ad = String(ct["@name"] ?? "");
      if (ad && !tipler.has(ad)) tipler.set(ad, tipOku(ad, ct));
    }
    for (const el of dizi<Dugum>(sema.element)) {
      const ad = String(el["@name"] ?? "");
      const ct = dizi<Dugum>(el.complexType)[0];
      if (ad && ct) ogeler.set(ad, { ns, alanlar: tipOku(ad, ct).alanlar });
    }
  }
  const islemler = new Map<string, Islem>();
  for (const bag of dizi<Dugum>(tanim.binding)) {
    for (const op of dizi<Dugum>(bag.operation)) {
      const ad = String(op["@name"] ?? "");
      const soap = dizi<Dugum>(op.operation)[0];
      const oge = ogeler.get(ad);
      if (ad && oge && !islemler.has(ad)) islemler.set(ad, { soapAction: String(soap?.["@soapAction"] ?? ""), parametreler: oge.alanlar, ns: oge.ns });
    }
  }
  return { tipler, islemler };
}

const onbellek = new Map<string, { wsdl: Wsdl; zaman: number }>();

export async function wsdlGetir(servisUrl: string, adi: string): Promise<Wsdl> {
  const o = onbellek.get(servisUrl);
  if (o && Date.now() - o.zaman < 6 * 3600_000) return o.wsdl;
  const metin = await ham(`${servisUrl}?singleWsdl`, { method: "GET" }, adi);
  const wsdl = wsdlCoz(metin);
  if (wsdl.islemler.size === 0) throw new KanalHatasi(`${adi} servis tanımı boş; site adresini kontrol edin.`);
  onbellek.set(servisUrl, { wsdl, zaman: Date.now() });
  return wsdl;
}

async function ham(url: string, init: RequestInit, adi: string): Promise<string> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(45_000) });
  } catch (e) {
    throw new KanalHatasi((e as Error).name === "TimeoutError" ? `${adi} 45 saniyede yanıt vermedi.` : `${adi} sunucusuna bağlanılamadı (adres yanlış ya da yönlendirme var; https://www. ile tam adresi girin).`);
  }
  const metin = await r.text();
  if (!r.ok && !metin.includes("Fault")) throw new KanalHatasi(`${adi} hata verdi (HTTP ${r.status}).`);
  return metin;
}

const kacis = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type SoapDeger = string | number | boolean | Date | null | undefined | SoapDeger[] | { [k: string]: SoapDeger };

function tipAlanlari(w: Wsdl, tipAdi: string, derinlik = 0): (Alan & { ns: string })[] {
  const t = w.tipler.get(tipAdi);
  if (!t || derinlik > 5) return [];
  return [...(t.taban ? tipAlanlari(w, t.taban, derinlik + 1) : []), ...t.alanlar.map((a) => ({ ...a, ns: t.ns }))];
}

function deger(v: SoapDeger): string {
  if (v instanceof Date) return v.toISOString().replace(/\.\d{3}Z$/, "");
  if (typeof v === "boolean") return v ? "true" : "false";
  return kacis(String(v));
}

/**
 * Bir değeri XSD tipine göre (alan sırasıyla) yazar. Öğenin ad alanı, onu bildiren tipin ad alanıdır (elNs);
 * kapsamdaki varsayılan ad alanı (kapsam) farklıysa öğeye xmlns yazılır.
 */
function yaz(w: Wsdl, adi: string, tipAdi: string, v: SoapDeger, elNs: string, kapsam: string): string {
  if (v === undefined) return "";
  const nsAttr = elNs !== kapsam ? ` xmlns="${kacis(elNs)}"` : "";
  if (v === null) return `<${adi}${nsAttr} i:nil="true" xmlns:i="http://www.w3.org/2001/XMLSchema-instance"/>`;
  const t = w.tipler.get(tipAdi);
  if (!t || typeof v !== "object" || v instanceof Date) return `<${adi}${nsAttr}>${deger(v)}</${adi}>`;
  const alanlar = tipAlanlari(w, tipAdi);
  if (Array.isArray(v)) {
    // ArrayOfX: tek alanlı (öğe adı ve tipi) sarmalayıcı
    const oge = alanlar[0];
    if (!oge) return "";
    return `<${adi}${nsAttr}>${v.map((x) => yaz(w, oge.ad, oge.tip, x, oge.ns, elNs)).join("")}</${adi}>`;
  }
  const ic = alanlar.map((a) => yaz(w, a.ad, a.tip, (v as Record<string, SoapDeger>)[a.ad], a.ns, elNs)).join("");
  return `<${adi}${nsAttr}>${ic}</${adi}>`;
}

const yanitAyristirici = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true, parseTagValue: false, isArray: (_ad, yol) => /Result\.[^.]+$/.test(String(yol)) || /\.(Varyasyonlar|Urunler|Resimler|Odemeler)\.[^.]+$/.test(String(yol)) });

/** Operasyonu konumsal değerlerle çağırır; Result düğümünü döndürür */
export async function soapCagir(servisUrl: string, adi: string, islem: string, degerler: SoapDeger[]): Promise<unknown> {
  const w = await wsdlGetir(servisUrl, adi);
  const op = w.islemler.get(islem);
  if (!op) throw new KanalHatasi(`${adi} servisinde ${islem} işlemi yok.`);
  const govde = op.parametreler.map((p, i) => yaz(w, p.ad, p.tip, degerler[i], op.ns, op.ns)).join("");
  const zarf = `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><${islem} xmlns="${kacis(op.ns)}">${govde}</${islem}></s:Body></s:Envelope>`;
  const metin = await ham(servisUrl, { method: "POST", headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: `"${op.soapAction}"` }, body: zarf }, adi);
  const v = yanitAyristirici.parse(metin) as Dugum;
  const body = (v.Envelope as Dugum | undefined)?.Body as Dugum | undefined;
  const fault = body?.Fault as Dugum | undefined;
  if (fault) {
    const m = String(fault.faultstring ?? (fault.Reason as Dugum | undefined)?.Text ?? "bilinmeyen hata").slice(0, 300);
    if (/yetki|uye ?kodu|üye ?kodu|unauthor/i.test(m)) throw new KanalHatasi(`${adi} yetki kodunu kabul etmedi: ${m}`, 401);
    throw new KanalHatasi(`${adi}: ${m}`);
  }
  if (!body || !(`${islem}Response` in body)) throw new KanalHatasi(`${adi} beklenmeyen bir yanıt verdi.`);
  const yanit = body[`${islem}Response`];
  // Boş yanıt öğesi (void işlemler) metin olarak gelir
  return yanit && typeof yanit === "object" ? (yanit as Dugum)[`${islem}Result`] : undefined;
}

/** "a.b.c" yolundaki listeyi dizi olarak verir (tek öğeli ya da boş listeler için güvenli) */
export function liste<T>(v: unknown, oge: string): T[] {
  if (!v || typeof v !== "object") return [];
  return dizi<T>((v as Dugum)[oge]);
}
