import type { z } from "zod";

/** Bir dış servisin (SMS, WhatsApp, e-belge, kargo, muhasebe, yedek) bağlantı tanımı */
export type KimlikDegerleri = Record<string, string>;

export type BaglantiAlani = {
  ad: string;
  etiket: string;
  tip: "metin" | "gizli" | "secim";
  secenekler?: { deger: string; etiket: string }[];
  ipucu?: string;
  /** Gizli olmayan tanımlayıcı: kayıtlı değer formda gösterilir. Diğerleri boş bırakılırsa eski değer korunur. */
  acik?: boolean;
  istegeBagli?: boolean;
};

export interface Servis {
  /** entegrasyon_hesaplari.tur */
  tur: string;
  /** Bağlı olduğu eklenti kodu (eklenti kapalıysa servis kullanılamaz) */
  eklenti: string;
  ad: string;
  aciklama: string;
  yardim: string[];
  alanlar: BaglantiAlani[];
  kimlikSemasi: z.ZodType<KimlikDegerleri>;
  /** Kimlik bilgilerini dener; servise özgü ayarlar (ör. hesap adı) döndürebilir */
  baglantiTesti(k: KimlikDegerleri): Promise<{ bilgi: string; ayarlar?: Record<string, unknown> }>;
}

/** Kullanıcıya gösterilecek servis hatası */
export class ServisHatasi extends Error {
  override name = "KullaniciHatasi";
}

/** Zaman aşımlı, yönlendirmesiz HTTP isteği; gövdeyi metin olarak döndürür */
export async function istek(
  servisAdi: string,
  url: string,
  init: { method?: string; headers?: Record<string, string>; govde?: unknown; ham?: string; zamanAsimi?: number } = {},
): Promise<{ durum: number; metin: string; json: () => unknown }> {
  const kontrol = new AbortController();
  const zaman = setTimeout(() => kontrol.abort(), init.zamanAsimi ?? 20_000);
  let r: Response;
  try {
    r = await fetch(url, {
      method: init.method ?? "GET",
      redirect: "error",
      signal: kontrol.signal,
      headers: {
        Accept: "application/json",
        ...(init.govde !== undefined ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
      body: init.ham ?? (init.govde !== undefined ? JSON.stringify(init.govde) : undefined),
    });
  } catch (e) {
    throw new ServisHatasi(`${servisAdi} sunucusuna bağlanılamadı${(e as Error).name === "AbortError" ? " (zaman aşımı)" : ""}.`);
  } finally {
    clearTimeout(zaman);
  }
  const metin = await r.text();
  return {
    durum: r.status,
    metin,
    json: () => {
      try {
        return JSON.parse(metin) as unknown;
      } catch {
        throw new ServisHatasi(`${servisAdi} beklenmeyen bir yanıt verdi.`);
      }
    },
  };
}

/** Türkiye cep telefonunu 5XXXXXXXXX biçimine getirir; geçersizse null */
export function cepTelefonu(girdi: string | null | undefined): string | null {
  if (!girdi) return null;
  let r = girdi.replace(/\D/g, "");
  if (r.startsWith("0090")) r = r.slice(4);
  else if (r.startsWith("90") && r.length === 12) r = r.slice(2);
  else if (r.startsWith("0") && r.length === 11) r = r.slice(1);
  return /^5\d{9}$/.test(r) ? r : null;
}
