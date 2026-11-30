import "server-only";
import { z } from "zod";
import { istek, ServisHatasi, type KimlikDegerleri, type Servis } from "../tanim";

/**
 * Paraşüt API v4 (https://apidocs.parasut.com). Kimlik: Paraşüt'ün verdiği istemci kimliği/gizli anahtarı ve
 * Paraşüt kullanıcı e-posta/şifresi (OAuth2 password grant), firma numarası (app.parasut.com/<firma no>/...).
 * Erişim belirteci 2 saat geçerli; süreç içinde önbelleğe alınır.
 */
const KOK = "https://api.parasut.com";

const belirtecler = new Map<string, { erisim: string; bitis: number }>();
const anahtar = (k: KimlikDegerleri) => `${k.clientId}:${k.eposta}:${k.firmaNo}`;

async function belirtec(k: KimlikDegerleri): Promise<string> {
  const onbellek = belirtecler.get(anahtar(k));
  if (onbellek && onbellek.bitis > Date.now() + 60_000) return onbellek.erisim;
  const govde = new URLSearchParams({
    grant_type: "password",
    client_id: k.clientId!,
    client_secret: k.clientSecret!,
    username: k.eposta!,
    password: k.sifre!,
    redirect_uri: "urn:ietf:wg:oauth:2.0:oob",
  });
  const r = await istek("Paraşüt", `${KOK}/oauth/token`, { method: "POST", ham: govde.toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  const v = (() => {
    try {
      return JSON.parse(r.metin) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
    } catch {
      return {};
    }
  })();
  if (!v.access_token) {
    if (v.error === "invalid_client") throw new ServisHatasi("Paraşüt istemci kimliği ya da gizli anahtarı hatalı.");
    if (v.error === "invalid_grant") throw new ServisHatasi("Paraşüt e-posta ya da şifresi hatalı.");
    throw new ServisHatasi(`Paraşüt oturumu açılamadı (${v.error_description ?? v.error ?? `HTTP ${r.durum}`}).`);
  }
  belirtecler.set(anahtar(k), { erisim: v.access_token, bitis: Date.now() + (v.expires_in ?? 7200) * 1000 });
  return v.access_token;
}

export type JsonApi<T = Record<string, unknown>> = { id: string; type: string; attributes: T; relationships?: Record<string, unknown> };

/** Firma kapsamlı JSON:API çağrısı; 401'de belirteç yenilenip bir kez tekrar denenir, 429'da beklenir */
export async function parasut<T>(k: KimlikDegerleri, yontem: string, yol: string, govde?: unknown, sorgu?: Record<string, string>): Promise<T> {
  const url = new URL(`${KOK}/v4/${encodeURIComponent(k.firmaNo!)}${yol}`);
  for (const [a, d] of Object.entries(sorgu ?? {})) url.searchParams.set(a, d);
  for (let deneme = 0; ; deneme++) {
    const r = await istek("Paraşüt", url.toString(), { method: yontem, govde, headers: { Authorization: `Bearer ${await belirtec(k)}` }, zamanAsimi: 30_000 });
    if (r.durum === 401 && deneme === 0) {
      belirtecler.delete(anahtar(k));
      continue;
    }
    if (r.durum === 429 && deneme < 3) {
      await new Promise((x) => setTimeout(x, 3000 * (deneme + 1)));
      continue;
    }
    if (r.durum === 404) throw new ServisHatasi(`Paraşüt kaydı bulunamadı (${yol.split("?")[0]}); firma numarasını kontrol edin.`);
    if (r.durum === 403) throw new ServisHatasi("Paraşüt kullanıcısının bu firmada yetkisi yok.");
    if (r.durum >= 400) {
      let m = "";
      try {
        const v = JSON.parse(r.metin) as { errors?: { title?: string; detail?: string }[] };
        m = (v.errors ?? []).map((e) => e.detail || e.title).filter(Boolean).join("; ");
      } catch {
        /* JSON değil */
      }
      throw new ServisHatasi(`Paraşüt kaydı reddetti: ${m.slice(0, 300) || `HTTP ${r.durum}`}`);
    }
    return (r.metin ? JSON.parse(r.metin) : {}) as T;
  }
}

export const parasutServisi: Servis = {
  tur: "parasut",
  eklenti: "parasut",
  ad: "Paraşüt",
  aciklama: "Onaylanan satış ve alış faturaları cari ve ürünleriyle Paraşüt hesabınıza aktarılır.",
  yardim: [
    "Paraşüt API erişimi için Paraşüt destekten (destek@parasut.com) API istemci kimliği (client_id) ve gizli anahtar (client_secret) isteyin.",
    "Firma numarası, Paraşüt'e girdiğinizde adres çubuğundaki sayıdır: app.parasut.com/123456/... → 123456.",
    "Paraşüt'e giriş yaptığınız e-posta ve şifreyi girin; mümkünse yalnız bu entegrasyon için ayrı bir Paraşüt kullanıcısı açın.",
    "Bağlandıktan sonra onaylanan her fatura birkaç dakika içinde Paraşüt'e geçer. Eski faturalar için aşağıdan tarih aralığı seçip aktarın.",
  ],
  alanlar: [
    { ad: "firmaNo", etiket: "Paraşüt firma numarası", tip: "metin", acik: true, ipucu: "123456" },
    { ad: "clientId", etiket: "İstemci kimliği (client_id)", tip: "metin", acik: true },
    { ad: "clientSecret", etiket: "Gizli anahtar (client_secret)", tip: "gizli" },
    { ad: "eposta", etiket: "Paraşüt kullanıcı e-postası", tip: "metin", acik: true },
    { ad: "sifre", etiket: "Paraşüt şifresi", tip: "gizli" },
  ],
  kimlikSemasi: z.object({
    firmaNo: z.string().trim().regex(/^\d{1,12}$/, "Firma numarası yalnız rakam olmalı."),
    clientId: z.string().trim().min(8, "İstemci kimliğini girin.").max(200),
    clientSecret: z.string().trim().min(8, "Gizli anahtarı girin.").max(200),
    eposta: z.string().trim().toLowerCase().email("Geçerli bir e-posta girin."),
    sifre: z.string().min(1, "Şifreyi girin.").max(200),
  }),

  async baglantiTesti(k) {
    belirtecler.delete(anahtar(k));
    const r = await parasut<{ data: JsonApi[]; meta?: { total_count?: number } }>(k, "GET", "/contacts", undefined, { "page[size]": "1" });
    return { bilgi: `Paraşüt firma ${k.firmaNo} bağlı · ${r.meta?.total_count ?? r.data.length} cari kaydı var` };
  },
};
