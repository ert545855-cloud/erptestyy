import "server-only";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import {
  davetler,
  denetimKayitlari,
  epostaSablonlari,
  firmaAyarlari,
  firmaEklentileri,
  firmalar,
  firmaTalepleri,
  kullanicilar,
  rolIzinleri,
  roller,
  uyelikler,
  webhookAbonelikleri,
  eklentiler,
  type FirmaTemasi,
} from "@/db/schema";
import type { Kiraci } from "@/modules/kiraci/baglam";
import { EYLEMLER, MODULLER, type Eylem, type Modul } from "@/modules/yetki/izinler";
import { rastgeleToken, sha256, sifrele } from "@/lib/sifreleme";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import { SISTEM_SABLONLARI, type SablonKodu } from "@/modules/eposta/sablonlar";
import { eklentiHaritasi } from "@/eklentiler/kayit-defteri";
import { webhookUrlGuvenli } from "@/eklentiler/webhook";
import { sluglastir } from "@/lib/utils";

export class AyarHatasi extends Error {
  constructor(m: string) {
    super(m);
    this.name = "AyarHatasi";
  }
}
type B = Pick<Kiraci, "firma" | "kullanici" | "paket">;
const bosNull = (v?: string) => (v && v.trim() ? v.trim() : null);

/* ------------------------------ Firma bilgileri ------------------------------ */

export const firmaBilgiSemasi = z.object({
  ad: z.string().trim().min(2, "Firma adı en az 2 karakter olmalı").max(120),
  vergiNo: z.string().trim().max(11).optional().transform(bosNull),
  vergiDairesi: z.string().trim().max(100).optional().transform(bosNull),
  adres: z.string().trim().max(1000).optional().transform(bosNull),
  telefon: z.string().trim().max(30).optional().transform(bosNull),
  eposta: z.string().trim().optional().transform(bosNull).pipe(z.string().email("Geçerli e-posta girin").nullable()),
  logoUrl: z.string().trim().optional().transform(bosNull).pipe(z.string().url("Geçerli bir adres girin").nullable()),
});

export async function firmaBilgisiGuncelle(tx: Tx, k: B, g: z.output<typeof firmaBilgiSemasi>) {
  await tx.update(firmalar).set(g).where(eq(firmalar.id, k.firma.id));
}

/* ----------------------------------- Tema ----------------------------------- */

export const temaSemasi = z.object({
  hazirTema: z.string().max(20).optional(),
  anaRenk: z
    .string()
    .optional()
    .transform((v) => v || undefined)
    .refine((v) => !v || /^#[0-9a-f]{6}$/i.test(v), "Renk #RRGGBB biçiminde olmalı"),
  koseYaricapi: z.coerce.number().min(0).max(24).default(10),
  yaziTipi: z.enum(["sistem", "inter", "serif", "mono"]).default("sistem"),
  varsayilanMod: z.enum(["acik", "koyu", "sistem"]).default("sistem"),
  yogunluk: z.enum(["rahat", "sikisik"]).default("rahat"),
  logoUrl: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined)
    .refine((v) => !v || /^https:\/\//.test(v), "Logo adresi https:// ile başlamalı"),
  ozelCss: z.string().max(5000, "Özel CSS en fazla 5000 karakter").optional(),
  gorunum: z.enum(["duz", "cam"]).default("duz"),
  cam: z
    .object({
      bulaniklik: z.coerce.number().min(0).max(40).default(16),
      opaklik: z.coerce.number().min(2).max(30).default(6),
      doygunluk: z.coerce.number().min(100).max(200).default(150),
      arkaPlanUrl: z
        .string()
        .trim()
        .max(500, "Adres çok uzun")
        .optional()
        .transform((v) => v || undefined)
        .refine((v) => !v || /^https:\/\/[^\s"'()<>\\]+$/.test(v), "Arka plan adresi https:// ile başlamalı ve boşluk/tırnak içermemeli"),
    })
    .optional(),
});

export async function temaKaydet(tx: Tx, k: B, t: FirmaTemasi) {
  await tx.update(firmaAyarlari).set({ tema: t }).where(eq(firmaAyarlari.firmaId, k.firma.id));
}

/* -------------------------------- Kullanıcılar -------------------------------- */

export async function uyeListesi(tx: Tx) {
  return tx
    .select({
      uyelikId: uyelikler.id,
      kullaniciId: kullanicilar.id,
      ad: kullanicilar.name,
      eposta: kullanicilar.email,
      rolId: roller.id,
      rol: roller.ad,
      rolKod: roller.kod,
      aktif: uyelikler.aktif,
      eklenme: uyelikler.createdAt,
    })
    .from(uyelikler)
    .innerJoin(kullanicilar, eq(kullanicilar.id, uyelikler.kullaniciId))
    .innerJoin(roller, eq(roller.id, uyelikler.rolId))
    .orderBy(kullanicilar.name);
}

export async function bekleyenDavetler(tx: Tx) {
  return tx
    .select({ id: davetler.id, eposta: davetler.eposta, rol: roller.ad, sonGecerlilik: davetler.sonGecerlilik })
    .from(davetler)
    .innerJoin(roller, eq(roller.id, davetler.rolId))
    .where(and(isNull(davetler.kabulAt), sql`${davetler.sonGecerlilik} > now()`))
    .orderBy(desc(davetler.createdAt));
}

export const davetSemasi = z.object({
  eposta: z.string().trim().toLowerCase().email("Geçerli bir e-posta girin"),
  rolId: z.string().uuid("Rol seçin"),
});

/** Mali müşavire verilen salt okunur rol (kullanıcı limitine sayılmaz) */
export const MUSAVIR_ROLU = "muhasebe";

export async function kullaniciDavetEt(
  tx: Tx,
  k: B,
  g: z.output<typeof davetSemasi>,
  davetAdresi: (token: string) => string,
) {
  const [rol] = await tx.select({ ad: roller.ad, kod: roller.kod }).from(roller).where(eq(roller.id, g.rolId));
  if (!rol) throw new AyarHatasi("Rol bulunamadı");
  // Mali müşavir (salt okunur muhasebe rolü) kullanıcı limitine sayılmaz
  if (k.paket.kullaniciLimiti !== null && rol.kod !== MUSAVIR_ROLU) {
    const muhasebeHaric = sql`${roller.kod} <> ${MUSAVIR_ROLU}`;
    const [aktif] = await tx.select({ n: count() }).from(uyelikler).innerJoin(roller, eq(roller.id, uyelikler.rolId)).where(and(eq(uyelikler.aktif, true), muhasebeHaric));
    const [bekleyen] = await tx
      .select({ n: count() })
      .from(davetler)
      .innerJoin(roller, eq(roller.id, davetler.rolId))
      .where(and(isNull(davetler.kabulAt), sql`${davetler.sonGecerlilik} > now()`, muhasebeHaric));
    if ((aktif?.n ?? 0) + (bekleyen?.n ?? 0) >= k.paket.kullaniciLimiti) {
      throw new AyarHatasi(`Paketinizin kullanıcı limiti (${k.paket.kullaniciLimiti}) dolu. Paketinizi yükseltin. (Mali müşavir limite sayılmaz.)`);
    }
  }
  if (rol.kod === "sahip") throw new AyarHatasi("Sahip rolü davetle verilemez");

  const zatenUye = await tx
    .select({ id: uyelikler.id })
    .from(uyelikler)
    .innerJoin(kullanicilar, eq(kullanicilar.id, uyelikler.kullaniciId))
    .where(sql`lower(${kullanicilar.email}) = ${g.eposta}`);
  if (zatenUye.length) throw new AyarHatasi("Bu kullanıcı zaten firmanızın üyesi");

  const token = rastgeleToken();
  await tx.insert(davetler).values({
    firmaId: k.firma.id,
    eposta: g.eposta,
    rolId: g.rolId,
    tokenHash: sha256(token),
    davetEden: k.kullanici.id,
    sonGecerlilik: new Date(Date.now() + 7 * 86_400_000),
  });
  await epostaKuyrugaEkle(tx, {
    firmaId: k.firma.id,
    alici: g.eposta,
    sablon: "kullanici_daveti",
    veri: { davet_eden: k.kullanici.ad, rol: rol.ad, baglanti: davetAdresi(token) },
  });
}

export async function uyeGuncelle(
  tx: Tx,
  k: B & Pick<Kiraci, "rol">,
  uyelikId: string,
  p: { rolId?: string; aktif?: boolean },
) {
  if (p.rolId) {
    const [hedefRol] = await tx.select({ kod: roller.kod }).from(roller).where(eq(roller.id, p.rolId));
    if (!hedefRol) throw new AyarHatasi("Rol bulunamadı");
    if (hedefRol.kod === "sahip" && k.rol.kod !== "sahip") throw new AyarHatasi("Sahip rolünü yalnızca bir sahip atayabilir");
  }
  const [u] = await tx
    .select({ kullaniciId: uyelikler.kullaniciId, rolKod: roller.kod })
    .from(uyelikler)
    .innerJoin(roller, eq(roller.id, uyelikler.rolId))
    .where(eq(uyelikler.id, uyelikId));
  if (!u) throw new AyarHatasi("Üye bulunamadı");
  if (u.kullaniciId === k.kullanici.id) throw new AyarHatasi("Kendi rolünüzü veya durumunuzu değiştiremezsiniz");
  if (u.rolKod === "sahip") {
    const [s] = await tx
      .select({ n: count() })
      .from(uyelikler)
      .innerJoin(roller, eq(roller.id, uyelikler.rolId))
      .where(and(eq(roller.kod, "sahip"), eq(uyelikler.aktif, true)));
    if ((s?.n ?? 0) <= 1) throw new AyarHatasi("Firmada en az bir aktif sahip kalmalı");
  }
  if (p.aktif === true && k.paket.kullaniciLimiti !== null) {
    const [aktif] = await tx.select({ n: count() }).from(uyelikler).where(eq(uyelikler.aktif, true));
    if ((aktif?.n ?? 0) >= k.paket.kullaniciLimiti) throw new AyarHatasi("Kullanıcı limiti dolu");
  }
  await tx.update(uyelikler).set(p).where(and(eq(uyelikler.id, uyelikId), eq(uyelikler.firmaId, k.firma.id)));
}

/* ----------------------------------- Roller ----------------------------------- */

export async function rolListesi(tx: Tx) {
  const r = await tx.select().from(roller).orderBy(desc(roller.sistemRolu), roller.ad);
  const iz = await tx.select().from(rolIzinleri);
  return r.map((rol) => ({
    ...rol,
    izinler: iz.filter((i) => i.rolId === rol.id).map((i) => `${i.modul}:${i.eylem}`),
  }));
}

export const rolSemasi = z.object({
  id: z.string().optional().transform((v) => v || null),
  ad: z.string().trim().min(2, "Rol adı en az 2 karakter").max(50),
  aciklama: z.string().trim().max(200).optional().transform(bosNull),
  izinler: z
    .array(z.string())
    .default([])
    .transform((l) =>
      l.filter((x) => {
        const [m, e] = x.split(":");
        return m! in MODULLER && e! in EYLEMLER;
      }),
    ),
});

export async function rolKaydet(tx: Tx, k: B, g: z.output<typeof rolSemasi>) {
  let rolId = g.id;
  if (rolId) {
    const [r] = await tx.select({ kod: roller.kod }).from(roller).where(eq(roller.id, rolId));
    if (!r) throw new AyarHatasi("Rol bulunamadı");
    if (r.kod === "sahip") throw new AyarHatasi("Sahip rolünün izinleri değiştirilemez");
    await tx.update(roller).set({ ad: g.ad, aciklama: g.aciklama }).where(eq(roller.id, rolId));
    await tx.delete(rolIzinleri).where(eq(rolIzinleri.rolId, rolId));
  } else {
    const kod = `ozel-${sluglastir(g.ad) || "rol"}-${rastgeleToken(3).toLowerCase()}`;
    const [r] = await tx
      .insert(roller)
      .values({ firmaId: k.firma.id, kod, ad: g.ad, aciklama: g.aciklama, sistemRolu: false })
      .returning({ id: roller.id });
    rolId = r!.id;
  }
  if (g.izinler.length) {
    await tx.insert(rolIzinleri).values(
      g.izinler.map((x) => {
        const [modul, eylem] = x.split(":") as [Modul, Eylem];
        return { firmaId: k.firma.id, rolId: rolId!, modul, eylem };
      }),
    );
  }
  return rolId!;
}

/* ------------------------------ E-posta (SMTP) ------------------------------ */

export const smtpSemasi = z.object({
  host: z.string().trim().min(3, "SMTP sunucusu girin"),
  port: z.coerce.number().int().min(1).max(65535),
  guvenli: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  kullanici: z.string().trim().min(1, "Kullanıcı adı girin"),
  parola: z.string().optional(),
  gonderenAd: z.string().trim().min(1, "Gönderen adı girin").max(100),
  gonderenEposta: z.string().trim().email("Geçerli e-posta girin"),
});

export async function smtpKaydet(tx: Tx, k: B, g: z.output<typeof smtpSemasi>) {
  const [mevcut] = await tx.select({ smtp: firmaAyarlari.smtp }).from(firmaAyarlari).where(eq(firmaAyarlari.firmaId, k.firma.id));
  const parolaSifreli = g.parola ? sifrele(g.parola) : mevcut?.smtp?.parolaSifreli;
  if (!parolaSifreli) throw new AyarHatasi("SMTP parolasını girin");
  const smtp = { host: g.host, port: g.port, guvenli: g.guvenli, kullanici: g.kullanici, parolaSifreli, gonderenAd: g.gonderenAd, gonderenEposta: g.gonderenEposta };
  await tx.update(firmaAyarlari).set({ smtp }).where(eq(firmaAyarlari.firmaId, k.firma.id));
  return smtp;
}

export async function smtpKaldir(tx: Tx, k: B) {
  await tx.update(firmaAyarlari).set({ smtp: null }).where(eq(firmaAyarlari.firmaId, k.firma.id));
}

export async function sablonKaydet(tx: Tx, k: B, kod: SablonKodu, konu: string, govde: string) {
  if (!(kod in SISTEM_SABLONLARI)) throw new AyarHatasi("Geçersiz şablon");
  if (konu.length > 200 || govde.length > 20000) throw new AyarHatasi("Şablon çok uzun");
  await tx
    .insert(epostaSablonlari)
    .values({ firmaId: k.firma.id, kod, konu, govde })
    .onConflictDoUpdate({ target: [epostaSablonlari.firmaId, epostaSablonlari.kod], set: { konu, govde } });
}

export async function sablonSifirla(tx: Tx, kod: string) {
  await tx.delete(epostaSablonlari).where(eq(epostaSablonlari.kod, kod));
}

/* --------------------------------- Eklentiler --------------------------------- */

export async function eklentiListesi(tx: Tx) {
  const katalog = await tx.select().from(eklentiler).orderBy(eklentiler.kategori, eklentiler.ad);
  const firma = await tx.select().from(firmaEklentileri);
  return katalog.map((e) => {
    const f = firma.find((x) => x.eklentiKod === e.kod);
    return { ...e, aktif: f?.aktif ?? false, ayarlar: f?.ayarlar ?? {}, tanim: eklentiHaritasi.get(e.kod) ?? null };
  });
}

export async function eklentiDurumu(tx: Tx, k: B, kod: string, aktif: boolean) {
  const [e] = await tx.select().from(eklentiler).where(eq(eklentiler.kod, kod));
  if (!e) throw new AyarHatasi("Eklenti bulunamadı");
  if (aktif && e.gerekliPaketler?.length && !e.gerekliPaketler.includes(k.paket.kod)) {
    throw new AyarHatasi(`Bu eklenti ${e.gerekliPaketler.join(", ")} paketlerinde kullanılabilir`);
  }
  await tx
    .insert(firmaEklentileri)
    .values({ firmaId: k.firma.id, eklentiKod: kod, aktif })
    .onConflictDoUpdate({ target: [firmaEklentileri.firmaId, firmaEklentileri.eklentiKod], set: { aktif } });
}

export async function eklentiAyarlari(tx: Tx, k: B, kod: string, ham: Record<string, unknown>) {
  const tanim = eklentiHaritasi.get(kod);
  if (!tanim) throw new AyarHatasi("Eklenti bulunamadı");
  const ayarlar: Record<string, unknown> = {};
  for (const a of tanim.ayarAlanlari ?? []) {
    const v = ham[a.ad];
    if (a.tip === "onay") ayarlar[a.ad] = v === "on" || v === true || v === "true";
    else if (a.tip === "sayi") {
      const n = Number(String(v ?? "").replace(",", "."));
      if (v !== undefined && v !== "" && !Number.isFinite(n)) throw new AyarHatasi(`${a.etiket}: sayı girin`);
      ayarlar[a.ad] = v === undefined || v === "" ? a.varsayilan : n;
    } else if (a.tip === "eposta") {
      const s = String(v ?? "").trim();
      if (s && !z.string().email().safeParse(s).success) throw new AyarHatasi(`${a.etiket}: geçerli e-posta girin`);
      ayarlar[a.ad] = s || null;
    } else ayarlar[a.ad] = String(v ?? "").slice(0, 500);
  }
  await tx
    .insert(firmaEklentileri)
    .values({ firmaId: k.firma.id, eklentiKod: kod, ayarlar })
    .onConflictDoUpdate({ target: [firmaEklentileri.firmaId, firmaEklentileri.eklentiKod], set: { ayarlar } });
}

export const webhookSemasi = z.object({
  url: z.string().trim().url("Geçerli bir adres girin").refine(webhookUrlGuvenli, "Yalnızca herkese açık https:// adresleri kullanılabilir"),
  olaylar: z.array(z.string()).min(1, "En az bir olay seçin"),
});

export async function webhookEkle(tx: Tx, k: B, g: z.output<typeof webhookSemasi>) {
  const gizli = `whsec_${rastgeleToken(24)}`;
  await tx.insert(webhookAbonelikleri).values({ firmaId: k.firma.id, url: g.url, olaylar: g.olaylar, gizliAnahtar: gizli });
  return gizli;
}

export async function webhookSil(tx: Tx, id: string) {
  await tx.delete(webhookAbonelikleri).where(eq(webhookAbonelikleri.id, id));
}

/* ------------------------------- KVKK / Denetim ------------------------------- */

export async function denetimListesi(tx: Tx, p: { tablo?: string; limit?: number } = {}) {
  return tx
    .select({
      id: denetimKayitlari.id,
      zaman: denetimKayitlari.createdAt,
      eylem: denetimKayitlari.eylem,
      tablo: denetimKayitlari.tablo,
      kayitId: denetimKayitlari.kayitId,
      eski: denetimKayitlari.eski,
      yeni: denetimKayitlari.yeni,
      ip: denetimKayitlari.ip,
      admin: denetimKayitlari.adminGoruntuleme,
      kullanici: kullanicilar.name,
    })
    .from(denetimKayitlari)
    .leftJoin(kullanicilar, eq(kullanicilar.id, denetimKayitlari.kullaniciId))
    .where(p.tablo ? eq(denetimKayitlari.tablo, p.tablo) : undefined)
    .orderBy(desc(denetimKayitlari.createdAt))
    .limit(p.limit ?? 200);
}

export async function hesapKapatmaTalebi(tx: Tx, k: B, aciklama: string | null) {
  const [mevcut] = await tx
    .select({ id: firmaTalepleri.id })
    .from(firmaTalepleri)
    .where(and(eq(firmaTalepleri.tip, "hesap_kapatma"), inArray(firmaTalepleri.durum, ["beklemede"])));
  if (mevcut) throw new AyarHatasi("Zaten bekleyen bir hesap kapatma talebiniz var");
  await tx.insert(firmaTalepleri).values({ firmaId: k.firma.id, tip: "hesap_kapatma", talepEden: k.kullanici.id, aciklama });
  await tx.update(firmalar).set({ kapatmaTalebiAt: new Date() }).where(eq(firmalar.id, k.firma.id));
}

export async function talepListesi(tx: Tx) {
  return tx.select().from(firmaTalepleri).orderBy(desc(firmaTalepleri.createdAt)).limit(20);
}
