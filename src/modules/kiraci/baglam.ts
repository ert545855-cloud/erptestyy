import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { kiraciIslemi, sistemIslemi, type KiraciBaglami, type Tx } from "@/db";
import {
  abonelikler,
  adminErisimKayitlari,
  firmaAyarlari,
  firmaEklentileri,
  firmalar,
  paketler,
  rolIzinleri,
  roller,
  uyelikler,
  type FirmaTemasi,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import { env } from "@/lib/env";
import { OlayToplayici } from "@/eklentiler/olaylar";
import { kuyruguArkadaIsle } from "@/modules/eposta/servis";
import { PAKETTEN_BAGIMSIZ, type Eylem, type IzinAnahtari, type Modul } from "@/modules/yetki/izinler";

export class YetkiHatasi extends Error {
  constructor(mesaj = "Bu işlem için yetkiniz yok.") {
    super(mesaj);
    this.name = "YetkiHatasi";
  }
}

export class SaltOkunurHatasi extends Error {
  constructor(mesaj = "Hesabınız salt okunur modda. Değişiklik yapılamaz.") {
    super(mesaj);
    this.name = "SaltOkunurHatasi";
  }
}

export type Kiraci = {
  firma: { id: string; ad: string; altAlanAdi: string; durum: string; logoUrl: string | null };
  kullanici: { id: string; ad: string; eposta: string; superAdmin: boolean };
  rol: { id: string | null; kod: string; ad: string };
  izinler: Set<IzinAnahtari>;
  paket: { kod: string; ad: string; moduller: string[]; kullaniciLimiti: number | null; urunLimiti: number | null; depoLimiti: number | null };
  abonelik: { durum: string; denemeBitis: Date | null; ekSureBitis: Date | null } | null;
  /** Kurulumda seçilen modüller; null = paketteki hepsi */
  firmaModulleri: Set<string> | null;
  /** Kurulum sihirbazı tamamlandı mı */
  kurulumTamam: boolean;
  /** Kayıt olmuş, ilk ödeme yapılmamış: yalnız abonelik sayfası açık */
  odemeBekliyor: boolean;
  tema: FirmaTemasi;
  aktifEklentiler: Set<string>;
  saltOkunur: boolean;
  adminGoruntuleme: boolean;
  /** Bu sayfadaki bağlantıların öneki ("" veya "/f/slug") */
  taban: string;
  db: KiraciBaglami;
};

/** Bağlantı öneki: subdomain/single modda "", path modda "/f/slug" */
export function tabanYol(slug: string): string {
  return env().TENANT_MODE === "path" ? `/f/${slug}` : "";
}

export function girisAdresi(slug: string, donus?: string): string {
  const d = donus ? `?donus=${encodeURIComponent(donus)}` : "";
  return `${tabanYol(slug)}/giris${d}`;
}

export const oturumGetir = cache(async () => {
  return auth().api.getSession({ headers: await headers() });
});

/** Firma özetini alt alan adından çözer (giriş sayfası vb. oturumsuz kullanım için) */
export const firmaBul = cache(async (slug: string) => {
  return sistemIslemi(async (tx) => {
    const [f] = await tx
      .select({
        id: firmalar.id,
        ad: firmalar.ad,
        altAlanAdi: firmalar.altAlanAdi,
        durum: firmalar.durum,
        logoUrl: firmalar.logoUrl,
        tema: firmaAyarlari.tema,
        moduller: firmaAyarlari.moduller,
        kurulumTamamAt: firmaAyarlari.kurulumTamamAt,
      })
      .from(firmalar)
      .leftJoin(firmaAyarlari, eq(firmaAyarlari.firmaId, firmalar.id))
      .where(and(sql`lower(${firmalar.altAlanAdi}) = ${slug.toLowerCase()}`, isNull(firmalar.deletedAt)))
      .limit(1);
    return f ?? null;
  });
});

/**
 * Kiracı bağlamını yükler ve doğrular:
 *  - oturum var mı, firma var mı, askıda/kapatılmış mı
 *  - kullanıcı bu firmanın aktif üyesi mi (veya süper admin görüntüleme modunda mı)
 *  - rol izinleri, paket modülleri, abonelik durumu
 * React cache ile istek başına bir kez çalışır.
 */
export const kiraciGetir = cache(async (slug: string): Promise<Kiraci> => {
  const h = await headers();
  const baslikSlug = h.get("x-firma-slug");
  if (baslikSlug && baslikSlug !== slug) notFound();

  const firma = await firmaBul(slug);
  if (!firma) notFound();

  const oturum = await oturumGetir();
  if (!oturum) redirect(girisAdresi(slug, h.get("x-pathname") ?? undefined));

  if (firma.durum === "askida" || firma.durum === "kapatildi") {
    redirect(`${tabanYol(slug)}/askida`);
  }

  const k = oturum.user as typeof oturum.user & { superAdmin?: boolean };
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || null;

  const veri = await sistemIslemi(async (tx) => {
    const [uyelik] = await tx
      .select({ rolId: uyelikler.rolId, rolKod: roller.kod, rolAd: roller.ad })
      .from(uyelikler)
      .innerJoin(roller, eq(roller.id, uyelikler.rolId))
      .where(and(eq(uyelikler.firmaId, firma.id), eq(uyelikler.kullaniciId, k.id), eq(uyelikler.aktif, true)))
      .limit(1);

    let adminGoruntuleme = false;
    if (!uyelik && k.superAdmin) {
      const c = await cookies();
      if (c.get("erp_admin_goruntuleme")?.value === firma.id) {
        const [erisim] = await tx
          .select({ id: adminErisimKayitlari.id })
          .from(adminErisimKayitlari)
          .where(
            and(
              eq(adminErisimKayitlari.firmaId, firma.id),
              eq(adminErisimKayitlari.adminId, k.id),
              gt(adminErisimKayitlari.bitis, sql`now()`),
            ),
          )
          .limit(1);
        adminGoruntuleme = !!erisim;
      }
    }
    if (!uyelik && !adminGoruntuleme) return null;

    const izinSatirlari = uyelik
      ? await tx.select({ modul: rolIzinleri.modul, eylem: rolIzinleri.eylem }).from(rolIzinleri).where(eq(rolIzinleri.rolId, uyelik.rolId))
      : [];

    const [ab] = await tx
      .select({
        durum: abonelikler.durum,
        denemeBitis: abonelikler.denemeBitis,
        ekSureBitis: abonelikler.ekSureBitis,
        paketKod: paketler.kod,
        paketAd: paketler.ad,
        moduller: paketler.moduller,
        kullaniciLimiti: paketler.kullaniciLimiti,
        urunLimiti: paketler.urunLimiti,
        depoLimiti: paketler.depoLimiti,
      })
      .from(abonelikler)
      .innerJoin(paketler, eq(paketler.id, abonelikler.paketId))
      .where(eq(abonelikler.firmaId, firma.id))
      .limit(1);

    const eklentiSatirlari = await tx
      .select({ kod: firmaEklentileri.eklentiKod })
      .from(firmaEklentileri)
      .where(and(eq(firmaEklentileri.firmaId, firma.id), eq(firmaEklentileri.aktif, true)));

    return { uyelik, adminGoruntuleme, izinSatirlari, ab, eklentiSatirlari };
  });

  if (!veri) redirect(`${tabanYol(slug)}/yetkisiz`);

  const { uyelik, adminGoruntuleme, izinSatirlari, ab, eklentiSatirlari } = veri;

  const faturalandirma = env().BILLING_ENABLED;
  // Deneme süresi dolmuş ve ödeme yoksa → salt okunur
  const denemeBitti = faturalandirma && ab?.durum === "deneme" && ab.denemeBitis !== null && ab.denemeBitis < new Date();
  const odemeBekliyor = faturalandirma && ab?.durum === "odeme_bekliyor";
  const saltOkunur =
    adminGoruntuleme ||
    odemeBekliyor ||
    firma.durum === "salt_okunur" ||
    (faturalandirma && (ab?.durum === "salt_okunur" || ab?.durum === "iptal")) ||
    denemeBitti;

  const izinler = new Set<IzinAnahtari>(
    adminGoruntuleme
      ? [] // görüntüleme modunda tüm modüllere okuma izni aşağıda verilir
      : izinSatirlari.map((i) => `${i.modul}:${i.eylem}` as IzinAnahtari),
  );
  if (adminGoruntuleme) {
    for (const m of ["stok", "cari", "satis", "kasa", "raporlar", "ariza", "eklentiler", "ayarlar", "kullanicilar", "abonelik"] as Modul[]) {
      izinler.add(`${m}:goruntule`);
    }
  }

  return {
    firma: { id: firma.id, ad: firma.ad, altAlanAdi: firma.altAlanAdi, durum: firma.durum, logoUrl: firma.logoUrl },
    kullanici: { id: k.id, ad: k.name, eposta: k.email, superAdmin: !!k.superAdmin },
    rol: uyelik ? { id: uyelik.rolId, kod: uyelik.rolKod, ad: uyelik.rolAd } : { id: null, kod: "destek", ad: "Destek (görüntüleme)" },
    izinler,
    paket: faturalandirma
      ? {
          kod: ab?.paketKod ?? "baslangic",
          ad: ab?.paketAd ?? "Başlangıç",
          moduller: ab?.moduller ?? ["stok", "cari"],
          kullaniciLimiti: ab?.kullaniciLimiti ?? 1,
          urunLimiti: ab?.urunLimiti ?? 500,
          depoLimiti: ab?.depoLimiti ?? 1,
        }
      : // Kendi sunucusunda (faturalandırma kapalı): her şey açık, limitsiz
        { kod: "isletme", ad: "Sınırsız", moduller: ["stok", "cari", "satis", "kasa", "raporlar", "ariza", "eklentiler", "coklu_depo"], kullaniciLimiti: null, urunLimiti: null, depoLimiti: null },
    abonelik:
      faturalandirma && ab ? { durum: denemeBitti ? "salt_okunur" : ab.durum, denemeBitis: ab.denemeBitis, ekSureBitis: ab.ekSureBitis } : null,
    firmaModulleri: firma.moduller ? new Set(firma.moduller) : null,
    kurulumTamam: !!firma.kurulumTamamAt,
    odemeBekliyor,
    tema: firma.tema ?? {},
    aktifEklentiler: new Set(eklentiSatirlari.map((e) => e.kod)),
    saltOkunur,
    adminGoruntuleme,
    taban: tabanYol(slug),
    db: {
      firmaId: firma.id,
      kullaniciId: k.id,
      ip,
      kullaniciAjani: h.get("user-agent"),
      saltOkunur,
      adminGoruntuleme,
    },
  };
});

/** Paket bu modülü içeriyor mu? */
export function paketteVar(k: Pick<Kiraci, "paket">, modul: Modul): boolean {
  if (PAKETTEN_BAGIMSIZ.includes(modul)) return true;
  return k.paket.moduller.includes(modul);
}

/** Modül paketinde var ve firma kurulumda bu modülü seçmiş mi? */
export function modulAcik(k: Pick<Kiraci, "paket" | "firmaModulleri">, modul: Modul): boolean {
  if (!paketteVar(k, modul)) return false;
  return PAKETTEN_BAGIMSIZ.includes(modul) || !k.firmaModulleri || k.firmaModulleri.has(modul);
}

export function izinVar(k: Kiraci, modul: Modul, eylem: Eylem = "goruntule"): boolean {
  return modulAcik(k, modul) && k.izinler.has(`${modul}:${eylem}`);
}

/** Sayfalarda: izin yoksa yetkisiz sayfasına yönlendirir */
export function sayfaIzni(k: Kiraci, modul: Modul, eylem: Eylem = "goruntule") {
  if (!paketteVar(k, modul)) redirect(`${k.taban}/abonelik?modul=${modul}`);
  if (!modulAcik(k, modul)) redirect(`${k.taban}/ayarlar/moduller?modul=${modul}`);
  if (!k.izinler.has(`${modul}:${eylem}`)) redirect(`${k.taban}/yetkisiz`);
}

/** Server action'larda: izin + salt okunur kontrolü, hata fırlatır */
export function islemIzni(k: Kiraci, modul: Modul, eylem: Eylem) {
  if (!paketteVar(k, modul)) throw new YetkiHatasi("Bu modül paketinizde yer almıyor.");
  if (!modulAcik(k, modul)) throw new YetkiHatasi("Bu modül firmanızda kapalı. Ayarlar → Modüller'den açabilirsiniz.");
  if (!k.izinler.has(`${modul}:${eylem}`)) throw new YetkiHatasi();
  if (eylem !== "goruntule" && eylem !== "disa_aktar" && k.saltOkunur) throw new SaltOkunurHatasi();
}

/** Aktif istekteki firmanın slug'ı (server action içinden) */
export async function aktifSlug(): Promise<string> {
  const h = await headers();
  const s = h.get("x-firma-slug");
  if (!s) throw new YetkiHatasi("Firma bağlamı bulunamadı.");
  return s;
}

/**
 * Server action kısayolu: bağlamı yükle, izni denetle, kiracı transaction'ı aç,
 * eklenti olaylarını topla ve commit sonrası işleyicileri çalıştır.
 */
export async function kiraciIslemiYap<T>(
  modul: Modul,
  eylem: Eylem,
  fn: (tx: Tx, k: Kiraci, olay: OlayToplayici) => Promise<T>,
): Promise<T> {
  const k = await kiraciGetir(await aktifSlug());
  islemIzni(k, modul, eylem);
  const olay = new OlayToplayici(k.firma.id, k.firma.altAlanAdi, k.kullanici.id);
  const sonuc = await kiraciIslemi(k.db, (tx) => fn(tx, k, olay));
  olay.bitir();
  kuyruguArkadaIsle();
  return sonuc;
}

/** Sayfalarda okuma kısayolu */
export async function kiraciOku<T>(k: Kiraci, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return kiraciIslemi(k.db, fn);
}
