import "server-only";
import { platformAyari } from "@/modules/platform/ayarlar";

/**
 * Hostinger Public API istemcisi (https://developers.hostinger.com).
 * Alan adı sorgulama/satın alma, siteye park etme ve SSL kurulumunu yapar.
 * Anahtar süper admin panelinden (Platform → Hostinger) girilir, şifreli saklanır.
 */

const TABAN = "https://developers.hostinger.com";

export class AlanAdiHatasi extends Error {
  constructor(
    m: string,
    public durum?: number,
  ) {
    super(m);
    this.name = "AlanAdiHatasi";
  }
}

async function istek<T>(token: string, yontem: "GET" | "POST" | "DELETE" | "PUT", yol: string, govde?: unknown): Promise<T> {
  let yanit: Response;
  try {
    yanit = await fetch(`${TABAN}${yol}`, {
      method: yontem,
      headers: { Authorization: `Bearer ${token}`, accept: "application/json", ...(govde ? { "content-type": "application/json" } : {}) },
      body: govde ? JSON.stringify(govde) : undefined,
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  } catch (e) {
    throw new AlanAdiHatasi(`Hostinger'a ulaşılamadı: ${(e as Error).message}`);
  }
  const metin = await yanit.text();
  let veri: unknown = null;
  try {
    veri = metin ? JSON.parse(metin) : null;
  } catch {
    veri = metin;
  }
  if (!yanit.ok) {
    const v = veri as { message?: string; errors?: Record<string, string[]> } | null;
    const ayrinti = v?.errors ? Object.values(v.errors).flat().join(" ") : "";
    const m =
      yanit.status === 401 ? "Hostinger API anahtarı geçersiz veya süresi dolmuş" : `${v?.message ?? `Hostinger isteği başarısız (${yanit.status})`}${ayrinti ? `: ${ayrinti}` : ""}`;
    throw new AlanAdiHatasi(m, yanit.status);
  }
  return veri as T;
}

async function yapilandirma() {
  const a = await platformAyari("hostinger");
  if (!a) throw new AlanAdiHatasi("Alan adı servisi henüz yapılandırılmadı. Lütfen daha sonra tekrar deneyin.");
  return a;
}

/** Hostinger hesap kullanıcı adı: ana sitenin bağlı olduğu hosting hesabı */
const hesapOnbellek = new Map<string, string>();
async function hesapAdi(token: string, anaSite: string) {
  const anahtar = `${token.slice(-6)}:${anaSite}`;
  const o = hesapOnbellek.get(anahtar);
  if (o) return o;
  for (let sayfa = 1; sayfa <= 20; sayfa++) {
    const l = await istek<{ data?: { username?: string; domain?: string | null }[]; meta?: { last_page?: number } }>(
      token,
      "GET",
      `/api/hosting/v1/websites?page=${sayfa}&per_page=100`,
    );
    const s = (l.data ?? []).find((w) => w.domain === anaSite && w.username);
    if (s?.username) {
      hesapOnbellek.set(anahtar, s.username);
      return s.username;
    }
    if (!l.data?.length || (l.meta?.last_page ?? sayfa) <= sayfa) break;
  }
  throw new AlanAdiHatasi(`${anaSite} bu Hostinger hesabında bulunamadı`);
}

/** Ayarları kaydetmeden önce anahtarı ve ana siteyi doğrular */
export async function hostingerTest(token: string, anaSite: string) {
  await hesapAdi(token, anaSite);
}

/* ------------------------------- Sorgulama ------------------------------- */

export type AlanAdiSonucu = {
  alanAdi: string;
  musait: boolean;
  premium: boolean;
  alternatif: boolean;
  /** KDV dahil müşteri fiyatı (kuruş, ilk yıl) — fiyat bulunamazsa null */
  fiyatKurus: number | null;
  /** Yenileme (2. yıl) KDV dahil müşteri fiyatı */
  yenilemeKurus: number | null;
  fiyatKalemi: string | null;
};

export const DESTEKLENEN_UZANTILAR = ["com", "net", "org", "store", "shop", "online", "site", "xyz", "co", "info", "tech", "app"] as const;
const KDV = 1.2;

type KatalogKalemi = { id: string; name: string; prices: { id: string; currency: string; price: number; first_period_price: number; period: number; period_unit: string }[] };

const katalogOnbellek = new Map<string, { k: KatalogKalemi | null; t: number }>();

async function katalog(token: string, uzanti: string) {
  const o = katalogOnbellek.get(uzanti);
  if (o && Date.now() - o.t < 6 * 3600_000) return o.k;
  const l = await istek<KatalogKalemi[]>(token, "GET", `/api/billing/v1/catalog?category=DOMAIN&name=${encodeURIComponent(`.${uzanti.toUpperCase()}*`)}`);
  const ad = `.${uzanti.toUpperCase()} Domain`;
  const k = l.find((x) => x.name === ad) ?? null;
  katalogOnbellek.set(uzanti, { k, t: Date.now() });
  return k;
}

function fiyatHesapla(k: KatalogKalemi | null, karTl: number) {
  const p = k?.prices.find((x) => x.period === 1 && x.period_unit === "year" && x.currency === "TRY");
  if (!p) return { fiyatKurus: null, yenilemeKurus: null, fiyatKalemi: null };
  const kar = Math.round(karTl * 100);
  // Müşteriye her zaman yenileme fiyatını baz alarak satıyoruz: ilk yıl indirimi platformda kalır, 2. yıl zarar edilmez
  const ilk = Math.ceil(Math.max(p.first_period_price, 1) * KDV) + kar;
  const yenileme = Math.ceil(p.price * KDV) + kar;
  return { fiyatKurus: Math.max(ilk, Math.ceil(p.first_period_price * KDV)), yenilemeKurus: yenileme, fiyatKalemi: p.id };
}

export function alanAdiAyristir(girdi: string): { ad: string; uzanti: string | null } {
  const s = girdi
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]!
    .replace(/[^a-z0-9.-]/g, "");
  const i = s.indexOf(".");
  if (i < 0) return { ad: s, uzanti: null };
  return { ad: s.slice(0, i), uzanti: s.slice(i + 1) || null };
}

export async function alanAdiSorgula(girdi: string): Promise<AlanAdiSonucu[]> {
  const { token, alanAdiKarTl } = await yapilandirma();
  const { ad, uzanti } = alanAdiAyristir(girdi);
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(ad)) throw new AlanAdiHatasi("Geçerli bir alan adı yazın (harf, rakam ve tire)");
  const uzantilar = uzanti ? [uzanti] : ["com", "net", "store", "shop", "online", "org"];
  for (const u of uzantilar) if (!(DESTEKLENEN_UZANTILAR as readonly string[]).includes(u)) throw new AlanAdiHatasi(`.${u} uzantısı şu an satılmıyor`);
  const l = await istek<{ domain: string | null; is_available: boolean; is_alternative: boolean; is_premium?: boolean; restriction: string | null }[]>(
    token,
    "POST",
    "/api/domains/v1/availability",
    { domain: ad, tlds: uzantilar, with_alternatives: false },
  );
  const sonuc: AlanAdiSonucu[] = [];
  for (const r of l) {
    if (!r.domain) continue;
    const u = r.domain.slice(r.domain.indexOf(".") + 1);
    const k = await katalog(token, u).catch(() => null);
    sonuc.push({
      alanAdi: r.domain,
      musait: r.is_available && !r.is_premium && !r.restriction,
      premium: !!r.is_premium,
      alternatif: r.is_alternative,
      ...fiyatHesapla(k, alanAdiKarTl),
    });
  }
  return sonuc.sort((a, b) => Number(b.musait) - Number(a.musait));
}

/* ------------------------------- Satın alma ------------------------------ */

export async function alanAdiSatinAl(alanAdi: string, fiyatKalemi: string) {
  const { token } = await yapilandirma();
  return istek<{ id?: number; status?: string }>(token, "POST", "/api/domains/v1/portfolio", { domain: alanAdi, item_id: fiyatKalemi });
}

export async function alanAdiDurumu(alanAdi: string) {
  const { token } = await yapilandirma();
  try {
    return await istek<{ domain: string; status: string; expires_at?: string }>(token, "GET", `/api/domains/v1/portfolio/${encodeURIComponent(alanAdi)}`);
  } catch (e) {
    if (e instanceof AlanAdiHatasi && e.durum === 404) return null;
    throw e;
  }
}

/* ----------------------------- Siteye bağlama ---------------------------- */

/** Alan adını ana siteye park eder (aynı uygulamayı sunar) ve SSL kurulumunu başlatır */
export async function siteyeBagla(alanAdi: string) {
  const { token, anaSite } = await yapilandirma();
  const k = await hesapAdi(token, anaSite);
  const taban = `/api/hosting/v1/accounts/${encodeURIComponent(k)}/websites/${encodeURIComponent(anaSite)}`;
  const parklar = await istek<{ domain: string }[] | { data?: { domain: string }[] }>(token, "GET", `${taban}/parked-domains`);
  const liste = Array.isArray(parklar) ? parklar : (parklar.data ?? []);
  if (!liste.some((p) => p.domain === alanAdi)) {
    await istek(token, "POST", `${taban}/parked-domains`, { parked_domain: alanAdi });
  }
  await sslKur(alanAdi).catch(() => undefined);
}

export async function siteBaglantisiniKaldir(alanAdi: string) {
  const { token, anaSite } = await yapilandirma();
  const k = await hesapAdi(token, anaSite);
  await istek(token, "DELETE", `/api/hosting/v1/accounts/${encodeURIComponent(k)}/websites/${encodeURIComponent(anaSite)}/parked-domains/${encodeURIComponent(alanAdi)}`).catch(
    (e) => {
      if (!(e instanceof AlanAdiHatasi && e.durum === 404)) throw e;
    },
  );
}

export async function sslKur(alanAdi: string) {
  const { token, anaSite } = await yapilandirma();
  const k = await hesapAdi(token, anaSite);
  await istek(token, "POST", `/api/hosting/v1/accounts/${encodeURIComponent(k)}/websites/${encodeURIComponent(alanAdi)}/ssl/setup`);
}

export async function sslDurumu(alanAdi: string) {
  const { token, anaSite } = await yapilandirma();
  const k = await hesapAdi(token, anaSite);
  return istek<{ status: string; provider: string | null; last_error: string | null; expires_at: string | null }>(
    token,
    "GET",
    `/api/hosting/v1/accounts/${encodeURIComponent(k)}/websites/${encodeURIComponent(alanAdi)}/ssl/status`,
  );
}

/** Ana sitenin IP'si: dışarıdan alınan alan adları için A kaydı talimatı */
export async function anaSiteBilgisi() {
  const { anaSite } = await yapilandirma();
  return { anaSite };
}
