import "server-only";
import { and, desc, eq, gte } from "drizzle-orm";
import type { Tx } from "@/db";
import { entegrasyonHesaplari, firmalar, yedekler } from "@/db/schema";
import { env } from "@/lib/env";
import { KullaniciHatasi } from "@/lib/islem";
import { bugunIso } from "@/lib/tarih";
import { hesapAyarla, hesapGetir, hesapHatasi, hesapKaydet, kimlikCoz, kullanilabilirHesap } from "@/modules/baglanti/servis";
import type { KimlikDegerleri } from "@/modules/baglanti/tanim";
import { tumVeriExcel } from "./tum-veri";

/**
 * Google Drive yedeği: firma kendi Google hesabıyla bir kez izin verir (yalnız uygulamanın oluşturduğu dosyalar:
 * drive.file kapsamı). Her gece tüm verinin Excel yedeği "SwipeVerse ERP Yedekleri" klasörüne yüklenir, son 30 tutulur.
 */
export type Vt = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
export const DRIVE_TUR = "google_drive";
const KLASOR = "SwipeVerse ERP Yedekleri";
const SAKLA = 30;
const KAPSAM = "https://www.googleapis.com/auth/drive.file";

export const driveYapilandirildi = () => !!(env().GOOGLE_CLIENT_ID && env().GOOGLE_CLIENT_SECRET);
export const driveDonusAdresi = () => `${env().APP_URL.replace(/\/$/, "")}/api/yedek/google/donus`;

export function driveYetkiAdresi(durum: string) {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", env().GOOGLE_CLIENT_ID!);
  u.searchParams.set("redirect_uri", driveDonusAdresi());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", KAPSAM);
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent");
  u.searchParams.set("include_granted_scopes", "true");
  u.searchParams.set("state", durum);
  return u.toString();
}

async function belirtec(govde: Record<string, string>) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env().GOOGLE_CLIENT_ID!, client_secret: env().GOOGLE_CLIENT_SECRET!, ...govde }).toString(),
    signal: AbortSignal.timeout(20_000),
  });
  const v = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string; error_description?: string };
  if (!v.access_token) {
    if (v.error === "invalid_grant") throw new KullaniciHatasi("Google izni geri alınmış ya da süresi dolmuş; Drive'ı yeniden bağlayın.");
    throw new KullaniciHatasi(`Google oturumu açılamadı (${v.error_description ?? v.error ?? r.status}).`);
  }
  return v;
}

async function drive<T>(erisim: string, yontem: string, url: string, govde?: BodyInit, tur?: string): Promise<T> {
  const r = await fetch(url, {
    method: yontem,
    headers: { Authorization: `Bearer ${erisim}`, ...(tur ? { "Content-Type": tur } : {}) },
    body: govde,
    signal: AbortSignal.timeout(120_000),
  });
  if (r.status === 204) return {} as T;
  const v = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!r.ok) throw new KullaniciHatasi(`Google Drive: ${v.error?.message?.slice(0, 200) ?? `HTTP ${r.status}`}`);
  return v;
}

/** Yetki kodunu yenileme belirtecine çevirir ve firmanın Drive hesabını kaydeder */
export async function driveBagla(vt: Vt, p: { firmaId: string; kullaniciId: string }, kod: string) {
  const t = await belirtec({ grant_type: "authorization_code", code: kod, redirect_uri: driveDonusAdresi() });
  if (!t.refresh_token) throw new KullaniciHatasi("Google kalıcı izin vermedi; Google hesabınızda uygulama erişimini kaldırıp yeniden deneyin.");
  const hakkinda = await drive<{ user?: { emailAddress?: string } }>(t.access_token!, "GET", "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)");
  const eposta = hakkinda.user?.emailAddress ?? "";
  await vt(async (tx) => hesapKaydet(tx, { ...p, tur: DRIVE_TUR, kimlik: { yenileme: t.refresh_token!, eposta }, ayarlar: { eposta } }, await hesapGetir(tx, DRIVE_TUR)));
  return eposta;
}

async function klasorId(erisim: string): Promise<string> {
  const q = encodeURIComponent(`name='${KLASOR}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const r = await drive<{ files?: { id: string }[] }>(erisim, "GET", `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=1`);
  if (r.files?.[0]) return r.files[0].id;
  const y = await drive<{ id: string }>(erisim, "POST", "https://www.googleapis.com/drive/v3/files?fields=id", JSON.stringify({ name: KLASOR, mimeType: "application/vnd.google-apps.folder" }), "application/json");
  return y.id;
}

/** Excel yedeğini Drive'a yükler, kaydını tutar ve eski yedekleri siler */
export async function yedekAl(vt: Vt, firmaId: string): Promise<{ dosyaAdi: string; boyut: number }> {
  const hesap = await vt((tx) => kullanilabilirHesap(tx, DRIVE_TUR, "drive_yedek"));
  if (!hesap) throw new KullaniciHatasi("Google Drive bağlı değil.");
  if (!driveYapilandirildi()) throw new KullaniciHatasi("Google Drive bu sunucuda yapılandırılmamış (GOOGLE_CLIENT_ID).");
  const k: KimlikDegerleri = kimlikCoz(hesap);
  const { veri, slug } = await vt(async (tx) => {
    const [f] = await tx.select({ slug: firmalar.altAlanAdi }).from(firmalar).where(eq(firmalar.id, firmaId));
    return { veri: await tumVeriExcel(tx, "SwipeVerse ERP yedeği"), slug: f?.slug ?? "firma" };
  });
  const saat = new Date(Date.now() + 3 * 3600_000).toISOString().slice(11, 16).replace(":", "");
  const dosyaAdi = `${slug}-yedek-${bugunIso()}-${saat}.xlsx`;
  try {
    const { access_token: erisim } = await belirtec({ grant_type: "refresh_token", refresh_token: k.yenileme! });
    const klasor = await klasorId(erisim!);
    const sinir = `swv${Date.now().toString(36)}`;
    const govde = Buffer.concat([
      Buffer.from(`--${sinir}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: dosyaAdi, parents: [klasor] })}\r\n--${sinir}\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n`),
      veri,
      Buffer.from(`\r\n--${sinir}--`),
    ]);
    const y = await drive<{ id: string }>(erisim!, "POST", "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", new Uint8Array(govde), `multipart/related; boundary=${sinir}`);
    await vt((tx) => tx.insert(yedekler).values({ firmaId, hedef: DRIVE_TUR, dosyaAdi, uzakId: y.id, boyut: veri.length, durum: "basarili" }));
    // Eski yedekler: klasörde en yeni 30 dosya kalır
    const q = encodeURIComponent(`'${klasor}' in parents and trashed=false`);
    const liste = await drive<{ files?: { id: string }[] }>(erisim!, "GET", `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&fields=files(id)&pageSize=100`);
    for (const f of (liste.files ?? []).slice(SAKLA)) await drive(erisim!, "DELETE", `https://www.googleapis.com/drive/v3/files/${f.id}`).catch(() => undefined);
    await hesapHatasi(vt, hesap.id, null);
    await vt((tx) => hesapAyarla(tx, hesap.id, { sonYedekAt: Date.now() }));
    return { dosyaAdi, boyut: veri.length };
  } catch (e) {
    const mesaj = (e as Error).message.slice(0, 400);
    await vt((tx) => tx.insert(yedekler).values({ firmaId, hedef: DRIVE_TUR, dosyaAdi, durum: "hata", hata: mesaj }));
    await hesapHatasi(vt, hesap.id, mesaj);
    await vt((tx) => hesapAyarla(tx, hesap.id, { sonYedekAt: Date.now() }));
    throw e;
  }
}

/** 5 dakikalık görevden: son denemeden 20 saat geçtiyse ve gece saatleriyse (TR 01-06) yedek alır */
export async function gerekirseYedekAl(vt: Vt, firmaId: string, simdi = new Date()) {
  const hesap = await vt((tx) => kullanilabilirHesap(tx, DRIVE_TUR, "drive_yedek"));
  if (!hesap || !driveYapilandirildi()) return false;
  const son = Number((hesap.ayarlar as { sonYedekAt?: number }).sonYedekAt ?? 0);
  const saat = (simdi.getUTCHours() + 3) % 24;
  if (simdi.getTime() - son < 20 * 3600_000 || saat < 1 || saat >= 6) return false;
  await yedekAl(vt, firmaId).catch(() => undefined);
  return true;
}

export async function sonYedekler(tx: Tx, limit = 15) {
  return tx
    .select()
    .from(yedekler)
    .where(and(eq(yedekler.hedef, DRIVE_TUR), gte(yedekler.createdAt, new Date(Date.now() - 60 * 86_400_000))))
    .orderBy(desc(yedekler.createdAt))
    .limit(limit);
}

/** Drive bağlantısını kaldırır (Google'daki izni de geri alır) */
export async function driveBaglantisiniKaldir(vt: Vt) {
  const h = await vt((tx) => hesapGetir(tx, DRIVE_TUR));
  if (!h) return;
  try {
    const k = kimlikCoz(h);
    if (k.yenileme) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(k.yenileme)}`, { method: "POST", signal: AbortSignal.timeout(10_000) }).catch(() => undefined);
  } catch {
    /* okunamayan kayıt: yalnız pasifleştir */
  }
  await vt((tx) => tx.update(entegrasyonHesaplari).set({ aktif: false }).where(eq(entegrasyonHesaplari.id, h.id)));
}
