import "server-only";
import { disAdresDogrula } from "@/lib/dis-adres";
import { KullaniciHatasi } from "@/lib/islem";

/** WooCommerce REST API v3 istemcisi. Anahtarlar yalnız https üzerinden gönderilir. */
export type WooBaglanti = { siteUrl: string; anahtar: string; gizli: string };

export class WooHatasi extends Error {
  constructor(
    m: string,
    readonly durum?: number,
  ) {
    super(m);
    this.name = "KullaniciHatasi";
  }
}

export async function woo<T = unknown>(
  b: WooBaglanti,
  method: "GET" | "POST" | "PUT",
  yol: string,
  { govde, sorgu }: { govde?: unknown; sorgu?: Record<string, string | number> } = {},
): Promise<{ veri: T; toplamSayfa: number }> {
  const kok = await disAdresDogrula(b.siteUrl, { yalnizHttps: true });
  const u = new URL(`${kok.origin}${kok.pathname.replace(/\/$/, "")}/wp-json/wc/v3/${yol.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(sorgu ?? {})) u.searchParams.set(k, String(v));

  const istek = async (sorguIleKimlik: boolean) => {
    const adres = new URL(u);
    const basliklar: Record<string, string> = { Accept: "application/json", "User-Agent": "SwipeVerseERP/1.0" };
    // Bazı sunucular Authorization başlığını PHP'ye iletmez; o durumda kimlik https sorgu parametresiyle gönderilir
    if (sorguIleKimlik) {
      adres.searchParams.set("consumer_key", b.anahtar);
      adres.searchParams.set("consumer_secret", b.gizli);
    } else basliklar.Authorization = `Basic ${Buffer.from(`${b.anahtar}:${b.gizli}`).toString("base64")}`;
    if (govde !== undefined) basliklar["Content-Type"] = "application/json";
    return fetch(adres, {
      method,
      headers: basliklar,
      body: govde !== undefined ? JSON.stringify(govde) : undefined,
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
      redirect: "error",
    });
  };

  let r: Response;
  try {
    r = await istek(false);
    if (r.status === 401) r = await istek(true);
  } catch (e) {
    const n = (e as Error).name;
    throw new WooHatasi(n === "TimeoutError" ? "Mağaza 30 saniyede yanıt vermedi." : "Mağazaya bağlanılamadı (adres yanlış ya da site kapalı; yönlendirme varsa son adresi girin).");
  }
  const metin = await r.text();
  let veri: unknown = null;
  try {
    veri = JSON.parse(metin);
  } catch {
    /* JSON değil */
  }
  if (!r.ok) {
    const m = (veri as { message?: string; code?: string } | null) ?? null;
    if (r.status === 401 || r.status === 403)
      throw new WooHatasi("Mağaza anahtarları geçersiz ya da yetkisi yok (WooCommerce → Ayarlar → Gelişmiş → REST API'de 'Okuma/Yazma' yetkili anahtar oluşturun).", r.status);
    if (r.status === 404 && m?.code === "rest_no_route") throw new WooHatasi("Bu sitede WooCommerce REST API bulunamadı (WooCommerce kurulu ve kalıcı bağlantılar açık olmalı).", 404);
    throw new WooHatasi(`Mağaza hata verdi (${r.status})${m?.message ? `: ${String(m.message).replace(/<[^>]+>/g, "").slice(0, 200)}` : ""}`, r.status);
  }
  if (veri === null) throw new WooHatasi("Mağazadan beklenmeyen yanıt geldi (JSON değil). Adresin WordPress sitesinin kökü olduğundan emin olun.");
  return { veri: veri as T, toplamSayfa: Number(r.headers.get("x-wp-totalpages") ?? "1") || 1 };
}

export function anahtarBicimiDogrula(anahtar: string, gizli: string) {
  if (!/^ck_[a-f0-9]{20,64}$/i.test(anahtar)) throw new KullaniciHatasi("Tüketici anahtarı ck_ ile başlamalı.");
  if (!/^cs_[a-f0-9]{20,64}$/i.test(gizli)) throw new KullaniciHatasi("Tüketici gizli anahtarı cs_ ile başlamalı.");
}

/* ------------------------------ Woo tipleri ------------------------------ */

export type WooUrun = {
  id: number;
  name: string;
  type: "simple" | "variable" | "grouped" | "external" | string;
  status: string;
  sku: string;
  price: string;
  regular_price: string;
  manage_stock: boolean;
  stock_quantity: number | null;
  images?: { src: string }[];
};

export type WooVaryasyon = {
  id: number;
  sku: string;
  price: string;
  regular_price: string;
  manage_stock: boolean | "parent";
  stock_quantity: number | null;
  attributes: { name: string; option: string }[];
  image?: { src: string } | null;
};

export type WooSiparis = {
  id: number;
  number: string;
  status: string;
  currency: string;
  date_created_gmt: string;
  date_modified_gmt: string;
  total: string;
  total_tax: string;
  prices_include_tax: boolean;
  customer_note?: string;
  payment_method_title?: string;
  billing: { first_name: string; last_name: string; company: string; email: string; phone: string; address_1: string; address_2: string; city: string; state: string; postcode: string };
  line_items: { id: number; name: string; product_id: number; variation_id: number; sku: string; quantity: number; total: string; total_tax: string }[];
  shipping?: { first_name: string; last_name: string; company: string; address_1: string; address_2: string; city: string; state: string; postcode: string; phone?: string } | null;
  shipping_lines: { method_title: string; total: string; total_tax: string }[];
  fee_lines: { name: string; total: string; total_tax: string }[];
};
