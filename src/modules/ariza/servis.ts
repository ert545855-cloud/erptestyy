import "server-only";
import { aliasedTable, and, asc, desc, eq, ilike, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { kiraciIslemi, type Tx } from "@/db";
import {
  arizaHareketleri,
  arizaKategorileri,
  arizalar,
  bakimPlanlari,
  belgeler,
  cariler,
  ekipmanlar,
  firmaAyarlari,
  kdvOranlari,
  konumlar,
  kullanicilar,
  uyelikler,
} from "@/db/schema";
import { KullaniciHatasi } from "@/lib/islem";
import { bildirimGonder } from "@/eklentiler/ortak";
import type { Kiraci } from "@/modules/kiraci/baglam";
import { belgeKaydet } from "@/modules/satis/servis";
import { belgeSemasi } from "@/modules/satis/sema";
import {
  ACIK_DURUMLAR,
  DURUMLAR,
  ONCELIKLER,
  VARSAYILAN_SLA,
  type arizaSemasi,
  type bakimPlanSemasi,
  type cozumSemasi,
  type Durum,
  type ekipmanSemasi,
  type kategoriSemasi,
  type konumSemasi,
  type Oncelik,
  type slaSemasi,
} from "./sema";

type B = Pick<Kiraci, "firma" | "kullanici" | "paket">;

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

/** "YYYY-MM-DD" Türkiye günü → o günün 09:00'u (TR) */
export const gunBaslangici = (gun: string) => new Date(`${gun}T09:00:00+03:00`);
/** Bir anın Türkiye'deki günü "YYYY-MM-DD" */
export const trGunu = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 10);
/** Türkiye gününün sonu (23:59) */
const gunSonu = (d: Date) => new Date(`${trGunu(d)}T23:59:00+03:00`);

/** Bakım periyodunu ileri sarar; ay sonu taşmalarında ayın son gününe kırpar */
export function periyotEkle(d: Date, birim: string, aralik: number): Date {
  const n = new Date(d);
  if (birim === "gun") n.setUTCDate(n.getUTCDate() + aralik);
  else if (birim === "hafta") n.setUTCDate(n.getUTCDate() + 7 * aralik);
  else {
    const gun = n.getUTCDate();
    n.setUTCDate(1);
    if (birim === "ay") n.setUTCMonth(n.getUTCMonth() + aralik);
    else n.setUTCFullYear(n.getUTCFullYear() + aralik);
    const sonGun = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 0)).getUTCDate();
    n.setUTCDate(Math.min(gun, sonGun));
  }
  return n;
}

export async function slaSaatleri(tx: Tx): Promise<Record<Oncelik, number>> {
  const [a] = await tx.select({ a: firmaAyarlari.arizaAyarlari }).from(firmaAyarlari).limit(1);
  return { ...VARSAYILAN_SLA, ...(a?.a?.sla ?? {}) };
}

async function hareket(tx: Tx, firmaId: string, arizaId: string, kullaniciId: string | null, tip: string, metin: string) {
  await tx.insert(arizaHareketleri).values({ firmaId, arizaId, kullaniciId, tip, metin });
}

async function yeniNo(tx: Tx, firmaId: string): Promise<string> {
  // Aynı anda açılan iki kayıt aynı numarayı almasın
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`ariza:${firmaId}`}, 0))`);
  const [r] = await tx.select({ m: sql<number | null>`max(substring(${arizalar.no} from '^ARZ-(\\d+)$')::int)` }).from(arizalar);
  return `ARZ-${String(Number(r?.m ?? 0) + 1).padStart(5, "0")}`;
}

async function kullaniciAdi(tx: Tx, id: string | null): Promise<string> {
  if (!id) return "—";
  const [u] = await tx.select({ ad: kullanicilar.name }).from(kullanicilar).where(eq(kullanicilar.id, id));
  return u?.ad ?? "—";
}

async function uyeMi(tx: Tx, kullaniciId: string) {
  const [u] = await tx.select({ id: uyelikler.id }).from(uyelikler).where(and(eq(uyelikler.kullaniciId, kullaniciId), eq(uyelikler.aktif, true)));
  if (!u) throw new KullaniciHatasi("Atanan kişi bu firmanın aktif kullanıcısı değil");
}

async function arizaGetir(tx: Tx, id: string) {
  const [a] = await tx.select().from(arizalar).where(and(eq(arizalar.id, id), isNull(arizalar.deletedAt)));
  if (!a) throw new KullaniciHatasi("Kayıt bulunamadı");
  return a;
}

/* ------------------------------------------------------------------ */
/* Arıza kaydı                                                          */
/* ------------------------------------------------------------------ */

export async function arizaKaydet(tx: Tx, k: B, g: z.output<typeof arizaSemasi>) {
  if (g.atananKullaniciId) await uyeMi(tx, g.atananKullaniciId);
  // Masraf carisi boşsa konumun kiracısı
  let cariId = g.cariId;
  if (!cariId && g.konumId) {
    const [kn] = await tx.select({ cariId: konumlar.cariId }).from(konumlar).where(eq(konumlar.id, g.konumId));
    cariId = kn?.cariId ?? null;
  }
  const sla = await slaSaatleri(tx);
  const alanlar = {
    baslik: g.baslik,
    aciklama: g.aciklama,
    kategoriId: g.kategoriId,
    konumId: g.konumId,
    ekipmanId: g.ekipmanId,
    cariId,
    bildiren: g.bildiren,
    oncelik: g.oncelik,
    atananKullaniciId: g.atananKullaniciId,
  };

  if (!g.id) {
    const no = await yeniNo(tx, k.firma.id);
    const [a] = await tx
      .insert(arizalar)
      .values({
        ...alanlar,
        firmaId: k.firma.id,
        no,
        durum: g.atananKullaniciId ? "atandi" : "acik",
        slaHedefAt: new Date(Date.now() + sla[g.oncelik] * 3600_000),
        olusturanId: k.kullanici.id,
      })
      .returning({ id: arizalar.id });
    await hareket(tx, k.firma.id, a!.id, k.kullanici.id, "olusturma", `Kayıt açıldı (${ONCELIKLER[g.oncelik]} öncelik)`);
    if (g.atananKullaniciId) {
      await hareket(tx, k.firma.id, a!.id, k.kullanici.id, "atama", `${await kullaniciAdi(tx, g.atananKullaniciId)} kişisine atandı`);
      if (g.atananKullaniciId !== k.kullanici.id)
        await bildirimGonder(tx, k.firma.id, { kullaniciId: g.atananKullaniciId, baslik: `Size iş emri atandı: ${no}`, mesaj: g.baslik, baglanti: `/ariza/${a!.id}` });
    }
    return a!.id;
  }

  const eski = await arizaGetir(tx, g.id);
  if (["kapandi", "iptal"].includes(eski.durum)) throw new KullaniciHatasi("Kapanmış kayıt düzenlenemez; önce yeniden açın");
  const ek: Partial<typeof arizalar.$inferInsert> = {};
  if (eski.oncelik !== g.oncelik) ek.slaHedefAt = new Date(eski.createdAt.getTime() + sla[g.oncelik] * 3600_000);
  if (eski.oncelik !== g.oncelik) ek.slaUyariAt = null;
  if (g.atananKullaniciId && eski.durum === "acik") ek.durum = "atandi";
  await tx.update(arizalar).set({ ...alanlar, ...ek }).where(eq(arizalar.id, g.id));
  if (eski.oncelik !== g.oncelik) await hareket(tx, k.firma.id, g.id, k.kullanici.id, "durum", `Öncelik: ${ONCELIKLER[eski.oncelik as Oncelik]} → ${ONCELIKLER[g.oncelik]}`);
  if (eski.atananKullaniciId !== g.atananKullaniciId) {
    await hareket(tx, k.firma.id, g.id, k.kullanici.id, "atama", g.atananKullaniciId ? `${await kullaniciAdi(tx, g.atananKullaniciId)} kişisine atandı` : "Atama kaldırıldı");
    if (g.atananKullaniciId && g.atananKullaniciId !== k.kullanici.id)
      await bildirimGonder(tx, k.firma.id, { kullaniciId: g.atananKullaniciId, baslik: `Size iş emri atandı: ${eski.no}`, mesaj: g.baslik, baglanti: `/ariza/${g.id}` });
  }
  return g.id;
}

/** Durum geçişleri: kapalı kayıt yalnız yeniden açılabilir */
export const GECISLER: Record<Durum, Durum[]> = {
  acik: ["atandi", "islemde", "beklemede", "cozuldu", "iptal"],
  atandi: ["acik", "islemde", "beklemede", "cozuldu", "iptal"],
  islemde: ["beklemede", "cozuldu", "iptal", "atandi"],
  beklemede: ["islemde", "cozuldu", "iptal"],
  cozuldu: ["kapandi", "islemde"],
  kapandi: ["islemde"],
  iptal: ["acik"],
};

export async function durumDegistir(tx: Tx, k: B, id: string, durum: Durum, not?: string | null) {
  const a = await arizaGetir(tx, id);
  const eski = a.durum as Durum;
  if (eski === durum) return;
  if (!GECISLER[eski].includes(durum)) throw new KullaniciHatasi(`“${DURUMLAR[eski]}” durumundan “${DURUMLAR[durum]}” durumuna geçilemez`);
  if (durum === "atandi" && !a.atananKullaniciId) throw new KullaniciHatasi("Önce bir kişiye atayın");
  const simdi = new Date();
  const set: Partial<typeof arizalar.$inferInsert> = { durum };
  if (durum === "islemde" && !a.mudahaleAt) set.mudahaleAt = simdi;
  if (durum === "cozuldu") set.cozulduAt = simdi;
  if (durum === "kapandi") {
    set.kapandiAt = simdi;
    if (!a.cozulduAt) set.cozulduAt = simdi;
  }
  // Yeniden açılış
  if (ACIK_DURUMLAR.includes(durum) && !ACIK_DURUMLAR.includes(eski)) {
    set.cozulduAt = null;
    set.kapandiAt = null;
  }
  await tx.update(arizalar).set(set).where(eq(arizalar.id, id));
  await hareket(tx, k.firma.id, id, k.kullanici.id, "durum", `${DURUMLAR[eski]} → ${DURUMLAR[durum]}${not ? `: ${not}` : ""}`);
  // Çözüldüğünde kaydı açan kişiye haber ver
  if (durum === "cozuldu" && a.olusturanId && a.olusturanId !== k.kullanici.id)
    await bildirimGonder(tx, k.firma.id, { kullaniciId: a.olusturanId, baslik: `Çözüldü: ${a.no}`, mesaj: a.baslik, baglanti: `/ariza/${id}` });
}

/** Teknisyen işi üzerine alır: atanan = kendisi, durum işlemde */
export async function uzerimeAl(tx: Tx, k: B, id: string) {
  const a = await arizaGetir(tx, id);
  if (!ACIK_DURUMLAR.includes(a.durum as Durum)) throw new KullaniciHatasi("Bu kayıt açık değil");
  await tx
    .update(arizalar)
    .set({ atananKullaniciId: k.kullanici.id, durum: "islemde", mudahaleAt: a.mudahaleAt ?? new Date() })
    .where(eq(arizalar.id, id));
  await hareket(tx, k.firma.id, id, k.kullanici.id, "atama", `${k.kullanici.ad} işi üzerine aldı`);
}

export async function yorumEkle(tx: Tx, k: B, id: string, metin: string) {
  await arizaGetir(tx, id);
  await hareket(tx, k.firma.id, id, k.kullanici.id, "yorum", metin);
}

export async function cozumKaydet(tx: Tx, k: B, g: z.output<typeof cozumSemasi>) {
  const a = await arizaGetir(tx, g.id);
  if (a.faturaBelgeId && g.maliyet !== a.maliyetKurus) throw new KullaniciHatasi("Faturası kesilmiş kaydın maliyeti değiştirilemez");
  await tx.update(arizalar).set({ cozumNotu: g.cozumNotu, maliyetKurus: g.maliyet }).where(eq(arizalar.id, g.id));
  if (a.maliyetKurus !== g.maliyet) await hareket(tx, k.firma.id, g.id, k.kullanici.id, "maliyet", `Maliyet: ${(g.maliyet / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL`);
}

export async function kontrolIsaretle(tx: Tx, id: string, sira: number, tamam: boolean) {
  const a = await arizaGetir(tx, id);
  const liste = [...a.kontrolListesi];
  if (!liste[sira]) throw new KullaniciHatasi("Madde bulunamadı");
  liste[sira] = { ...liste[sira]!, tamam };
  await tx.update(arizalar).set({ kontrolListesi: liste }).where(eq(arizalar.id, id));
}

export async function arizaSil(tx: Tx, k: B, id: string) {
  const a = await arizaGetir(tx, id);
  if (a.faturaBelgeId) throw new KullaniciHatasi("Faturası kesilmiş kayıt silinemez");
  await tx.update(arizalar).set({ deletedAt: new Date() }).where(eq(arizalar.id, id));
  await hareket(tx, k.firma.id, id, k.kullanici.id, "durum", "Kayıt silindi");
}

/** Masrafı kiracının carisine taslak satış faturası olarak keser; kullanıcı faturayı kontrol edip onaylar */
export async function kiraciyaFaturala(tx: Tx, k: B, id: string): Promise<string> {
  const a = await arizaGetir(tx, id);
  if (a.faturaBelgeId) throw new KullaniciHatasi("Bu kaydın faturası zaten kesildi");
  if (!["cozuldu", "kapandi"].includes(a.durum)) throw new KullaniciHatasi("Fatura için kayıt çözülmüş ya da kapanmış olmalı");
  if (!a.cariId) throw new KullaniciHatasi("Masrafın yansıtılacağı cariyi (kiracı) seçin");
  if (a.maliyetKurus <= 0) throw new KullaniciHatasi("Önce çözüm bölümüne maliyeti girin");
  const [kdv] = await tx.select({ oran: kdvOranlari.oran }).from(kdvOranlari).where(eq(kdvOranlari.varsayilan, true)).limit(1);
  const g = belgeSemasi.parse({
    tur: "fatura",
    yon: "satis",
    cariId: a.cariId,
    tarih: trGunu(new Date()),
    notlar: `${a.no} numaralı arıza/bakım kaydının masrafıdır.`,
    kdvDahilFiyat: false,
    satirlar: [
      {
        aciklama: `${a.tur === "bakim" ? "Bakım" : "Arıza onarımı"} ${a.no}: ${a.baslik}`.slice(0, 500),
        miktar: "1",
        birim: "ADET",
        birimFiyat: a.maliyetKurus / 100,
        iskontoYuzde: 0,
        kdvOrani: kdv?.oran ?? 20,
      },
    ],
  });
  const belgeId = await belgeKaydet(tx, k, g);
  await tx.update(arizalar).set({ faturaBelgeId: belgeId }).where(eq(arizalar.id, id));
  await hareket(tx, k.firma.id, id, k.kullanici.id, "fatura", "Kiracıya taslak satış faturası oluşturuldu");
  return belgeId;
}

/* ------------------------------------------------------------------ */
/* Listeler                                                             */
/* ------------------------------------------------------------------ */

const atanan = aliasedTable(kullanicilar, "atanan");

export type ArizaFiltresi = { grup?: string; atanan?: string; kategori?: string; konum?: string; oncelik?: string; tur?: string; q?: string; sayfa?: number };

export async function arizaListesi(tx: Tx, kullaniciId: string, f: ArizaFiltresi) {
  const kosul: SQL[] = [isNull(arizalar.deletedAt)];
  if (f.grup === "kapali") kosul.push(inArray(arizalar.durum, ["cozuldu", "kapandi", "iptal"]));
  else if (f.grup !== "tumu") kosul.push(inArray(arizalar.durum, ACIK_DURUMLAR));
  if (f.atanan === "ben") kosul.push(eq(arizalar.atananKullaniciId, kullaniciId));
  else if (f.atanan === "yok") kosul.push(isNull(arizalar.atananKullaniciId));
  else if (f.atanan && /^[0-9a-f-]{36}$/.test(f.atanan)) kosul.push(eq(arizalar.atananKullaniciId, f.atanan));
  if (f.kategori && /^[0-9a-f-]{36}$/.test(f.kategori)) kosul.push(eq(arizalar.kategoriId, f.kategori));
  if (f.konum && /^[0-9a-f-]{36}$/.test(f.konum)) kosul.push(eq(arizalar.konumId, f.konum));
  if (f.oncelik && f.oncelik in ONCELIKLER) kosul.push(eq(arizalar.oncelik, f.oncelik));
  if (f.tur === "ariza" || f.tur === "bakim") kosul.push(eq(arizalar.tur, f.tur));
  if (f.q?.trim()) {
    const q = `%${f.q.trim().replace(/[%_]/g, "")}%`;
    kosul.push(or(ilike(arizalar.no, q), ilike(arizalar.baslik, q), ilike(arizalar.bildiren, q))!);
  }
  const boyut = 50;
  const sayfa = Math.max(1, f.sayfa ?? 1);
  const where = and(...kosul);
  const [satirlar, [toplam]] = await Promise.all([
    tx
      .select({
        id: arizalar.id,
        no: arizalar.no,
        tur: arizalar.tur,
        baslik: arizalar.baslik,
        oncelik: arizalar.oncelik,
        durum: arizalar.durum,
        slaHedefAt: arizalar.slaHedefAt,
        planlananTarih: arizalar.planlananTarih,
        createdAt: arizalar.createdAt,
        kategori: arizaKategorileri.ad,
        konum: konumlar.ad,
        kat: konumlar.kat,
        atanan: atanan.name,
      })
      .from(arizalar)
      .leftJoin(arizaKategorileri, eq(arizaKategorileri.id, arizalar.kategoriId))
      .leftJoin(konumlar, eq(konumlar.id, arizalar.konumId))
      .leftJoin(atanan, eq(atanan.id, arizalar.atananKullaniciId))
      .where(where)
      .orderBy(
        sql`CASE ${arizalar.durum} WHEN 'acik' THEN 0 WHEN 'atandi' THEN 0 WHEN 'islemde' THEN 0 WHEN 'beklemede' THEN 0 ELSE 1 END`,
        sql`CASE ${arizalar.oncelik} WHEN 'acil' THEN 0 WHEN 'yuksek' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END`,
        asc(arizalar.slaHedefAt),
        desc(arizalar.createdAt),
      )
      .limit(boyut)
      .offset((sayfa - 1) * boyut),
    tx.select({ n: sql<number>`count(*)::int` }).from(arizalar).where(where),
  ]);
  return { satirlar, toplam: toplam?.n ?? 0, sayfa, boyut };
}

export async function arizaDetay(tx: Tx, id: string) {
  const olusturan = aliasedTable(kullanicilar, "olusturan");
  const [a] = await tx
    .select({
      ariza: arizalar,
      kategori: arizaKategorileri.ad,
      konum: konumlar.ad,
      kat: konumlar.kat,
      ekipman: ekipmanlar.ad,
      ekipmanKod: ekipmanlar.kod,
      cari: cariler.unvan,
      atanan: atanan.name,
      olusturan: olusturan.name,
      faturaNo: belgeler.belgeNo,
      faturaDurum: belgeler.durum,
    })
    .from(arizalar)
    .leftJoin(arizaKategorileri, eq(arizaKategorileri.id, arizalar.kategoriId))
    .leftJoin(konumlar, eq(konumlar.id, arizalar.konumId))
    .leftJoin(ekipmanlar, eq(ekipmanlar.id, arizalar.ekipmanId))
    .leftJoin(cariler, eq(cariler.id, arizalar.cariId))
    .leftJoin(atanan, eq(atanan.id, arizalar.atananKullaniciId))
    .leftJoin(olusturan, eq(olusturan.id, arizalar.olusturanId))
    .leftJoin(belgeler, eq(belgeler.id, arizalar.faturaBelgeId))
    .where(and(eq(arizalar.id, id), isNull(arizalar.deletedAt)));
  if (!a) return null;
  const hareketler = await tx
    .select({ id: arizaHareketleri.id, tip: arizaHareketleri.tip, metin: arizaHareketleri.metin, zaman: arizaHareketleri.createdAt, kisi: kullanicilar.name })
    .from(arizaHareketleri)
    .leftJoin(kullanicilar, eq(kullanicilar.id, arizaHareketleri.kullaniciId))
    .where(eq(arizaHareketleri.arizaId, id))
    .orderBy(desc(arizaHareketleri.createdAt));
  return { ...a, hareketler };
}

/** Atama ve seçim listeleri */
export async function secenekler(tx: Tx) {
  const [kategoriler, konumListesi, ekipmanListesi, kisiler] = await Promise.all([
    tx.select({ id: arizaKategorileri.id, ad: arizaKategorileri.ad, aktif: arizaKategorileri.aktif }).from(arizaKategorileri).orderBy(asc(arizaKategorileri.sira), asc(arizaKategorileri.ad)),
    tx.select({ id: konumlar.id, ad: konumlar.ad, kat: konumlar.kat, cariId: konumlar.cariId }).from(konumlar).where(eq(konumlar.aktif, true)).orderBy(asc(konumlar.kat), asc(konumlar.ad)),
    tx.select({ id: ekipmanlar.id, ad: ekipmanlar.ad, kod: ekipmanlar.kod, konumId: ekipmanlar.konumId }).from(ekipmanlar).where(eq(ekipmanlar.aktif, true)).orderBy(asc(ekipmanlar.ad)),
    tx
      .select({ id: kullanicilar.id, ad: kullanicilar.name })
      .from(uyelikler)
      .innerJoin(kullanicilar, eq(kullanicilar.id, uyelikler.kullaniciId))
      .where(eq(uyelikler.aktif, true))
      .orderBy(asc(kullanicilar.name)),
  ]);
  return { kategoriler, konumlar: konumListesi, ekipmanlar: ekipmanListesi, kisiler };
}

/** Ana sayfa ve liste üstü sayaçları */
export async function arizaOzeti(tx: Tx, kullaniciId: string) {
  const [r] = await tx
    .select({
      acik: sql<number>`count(*) filter (where ${inArray(arizalar.durum, ACIK_DURUMLAR)})::int`,
      slaAsan: sql<number>`count(*) filter (where ${inArray(arizalar.durum, ACIK_DURUMLAR)} and ${arizalar.slaHedefAt} < now())::int`,
      bana: sql<number>`count(*) filter (where ${inArray(arizalar.durum, ACIK_DURUMLAR)} and ${arizalar.atananKullaniciId} = ${kullaniciId})::int`,
      atanmamis: sql<number>`count(*) filter (where ${arizalar.durum} = 'acik' and ${arizalar.atananKullaniciId} is null)::int`,
      bugunBakim: sql<number>`count(*) filter (where ${inArray(arizalar.durum, ACIK_DURUMLAR)} and ${arizalar.tur} = 'bakim' and ${arizalar.planlananTarih} <= ${gunSonu(new Date()).toISOString()}::timestamptz)::int`,
      buAyCozulen: sql<number>`count(*) filter (where ${arizalar.cozulduAt} >= date_trunc('month', now()))::int`,
    })
    .from(arizalar)
    .where(isNull(arizalar.deletedAt));
  return r ?? { acik: 0, slaAsan: 0, bana: 0, atanmamis: 0, bugunBakim: 0, buAyCozulen: 0 };
}

/* ------------------------------------------------------------------ */
/* Tanımlar                                                             */
/* ------------------------------------------------------------------ */

export async function kategoriKaydet(tx: Tx, k: B, g: z.output<typeof kategoriSemasi>) {
  try {
    if (g.id) await tx.update(arizaKategorileri).set({ ad: g.ad, aktif: g.aktif }).where(eq(arizaKategorileri.id, g.id));
    else {
      const [r] = await tx.select({ m: sql<number>`coalesce(max(${arizaKategorileri.sira}), -1)::int` }).from(arizaKategorileri);
      await tx.insert(arizaKategorileri).values({ firmaId: k.firma.id, ad: g.ad, aktif: g.aktif, sira: (r?.m ?? -1) + 1 });
    }
  } catch (e) {
    if ((e as { code?: string }).code === "23505" || (e as { cause?: { code?: string } }).cause?.code === "23505") throw new KullaniciHatasi("Bu adda bir kategori zaten var");
    throw e;
  }
}

export async function konumKaydet(tx: Tx, k: B, g: z.output<typeof konumSemasi>) {
  try {
    const v = { ad: g.ad, kat: g.kat, tur: g.tur, cariId: g.cariId };
    if (g.id) await tx.update(konumlar).set(v).where(eq(konumlar.id, g.id));
    else await tx.insert(konumlar).values({ ...v, firmaId: k.firma.id });
  } catch (e) {
    if ((e as { code?: string }).code === "23505" || (e as { cause?: { code?: string } }).cause?.code === "23505") throw new KullaniciHatasi("Bu adda bir konum zaten var");
    throw e;
  }
}

export async function konumPasifle(tx: Tx, id: string) {
  await tx.update(konumlar).set({ aktif: false }).where(eq(konumlar.id, id));
}

export async function ekipmanKaydet(tx: Tx, k: B, g: z.output<typeof ekipmanSemasi>) {
  const v = { ad: g.ad, kod: g.kod, konumId: g.konumId, kategoriId: g.kategoriId, marka: g.marka, model: g.model, seriNo: g.seriNo, notlar: g.notlar };
  if (g.id) await tx.update(ekipmanlar).set(v).where(eq(ekipmanlar.id, g.id));
  else await tx.insert(ekipmanlar).values({ ...v, firmaId: k.firma.id });
}

export async function ekipmanPasifle(tx: Tx, id: string) {
  await tx.update(ekipmanlar).set({ aktif: false }).where(eq(ekipmanlar.id, id));
}

export async function tanimlar(tx: Tx) {
  const [kategoriler, konumListesi, ekipmanListesi] = await Promise.all([
    tx
      .select({ id: arizaKategorileri.id, ad: arizaKategorileri.ad, aktif: arizaKategorileri.aktif, kayit: sql<number>`(select count(*)::int from ${arizalar} where ${arizalar.kategoriId} = ${arizaKategorileri.id})` })
      .from(arizaKategorileri)
      .orderBy(asc(arizaKategorileri.sira), asc(arizaKategorileri.ad)),
    tx
      .select({ id: konumlar.id, ad: konumlar.ad, kat: konumlar.kat, tur: konumlar.tur, cariId: konumlar.cariId, cari: cariler.unvan })
      .from(konumlar)
      .leftJoin(cariler, eq(cariler.id, konumlar.cariId))
      .where(eq(konumlar.aktif, true))
      .orderBy(asc(konumlar.kat), asc(konumlar.ad)),
    tx
      .select({
        id: ekipmanlar.id,
        ad: ekipmanlar.ad,
        kod: ekipmanlar.kod,
        konumId: ekipmanlar.konumId,
        konum: konumlar.ad,
        kategoriId: ekipmanlar.kategoriId,
        marka: ekipmanlar.marka,
        model: ekipmanlar.model,
        seriNo: ekipmanlar.seriNo,
        notlar: ekipmanlar.notlar,
      })
      .from(ekipmanlar)
      .leftJoin(konumlar, eq(konumlar.id, ekipmanlar.konumId))
      .where(eq(ekipmanlar.aktif, true))
      .orderBy(asc(ekipmanlar.ad)),
  ]);
  return { kategoriler, konumlar: konumListesi, ekipmanlar: ekipmanListesi };
}

export async function slaKaydet(tx: Tx, k: B, g: z.output<typeof slaSemasi>) {
  const [m] = await tx.select({ a: firmaAyarlari.arizaAyarlari }).from(firmaAyarlari).where(eq(firmaAyarlari.firmaId, k.firma.id));
  await tx.update(firmaAyarlari).set({ arizaAyarlari: { ...(m?.a ?? {}), sla: g } }).where(eq(firmaAyarlari.firmaId, k.firma.id));
}

/* ------------------------------------------------------------------ */
/* Periyodik bakım                                                      */
/* ------------------------------------------------------------------ */

export async function bakimPlanKaydet(tx: Tx, k: B, g: z.output<typeof bakimPlanSemasi>) {
  if (g.atananKullaniciId) await uyeMi(tx, g.atananKullaniciId);
  const v = {
    ad: g.ad,
    aciklama: g.aciklama,
    ekipmanId: g.ekipmanId,
    konumId: g.konumId,
    kategoriId: g.kategoriId,
    periyotBirim: g.periyotBirim,
    periyotAralik: g.periyotAralik,
    sonrakiTarih: gunBaslangici(g.sonrakiTarih),
    onceGun: g.onceGun,
    atananKullaniciId: g.atananKullaniciId,
    oncelik: g.oncelik,
    kontrolListesi: g.kontrolListesi,
    aktif: g.aktif,
  };
  if (g.id) {
    await tx.update(bakimPlanlari).set(v).where(eq(bakimPlanlari.id, g.id));
    return g.id;
  }
  const [p] = await tx.insert(bakimPlanlari).values({ ...v, firmaId: k.firma.id }).returning({ id: bakimPlanlari.id });
  return p!.id;
}

export async function bakimPlanSil(tx: Tx, id: string) {
  await tx.delete(bakimPlanlari).where(eq(bakimPlanlari.id, id));
}

export async function bakimPlanListesi(tx: Tx) {
  return tx
    .select({
      plan: bakimPlanlari,
      ekipman: ekipmanlar.ad,
      konum: konumlar.ad,
      kategori: arizaKategorileri.ad,
      atanan: atanan.name,
      acikIsEmri: sql<number>`(select count(*)::int from ${arizalar} where ${arizalar.bakimPlanId} = ${bakimPlanlari.id} and ${arizalar.durum} in ('acik','atandi','islemde','beklemede') and ${arizalar.deletedAt} is null)`,
    })
    .from(bakimPlanlari)
    .leftJoin(ekipmanlar, eq(ekipmanlar.id, bakimPlanlari.ekipmanId))
    .leftJoin(konumlar, eq(konumlar.id, bakimPlanlari.konumId))
    .leftJoin(arizaKategorileri, eq(arizaKategorileri.id, bakimPlanlari.kategoriId))
    .leftJoin(atanan, eq(atanan.id, bakimPlanlari.atananKullaniciId))
    .orderBy(desc(bakimPlanlari.aktif), asc(bakimPlanlari.sonrakiTarih));
}

/**
 * Vadesi gelen bakım planlarından iş emri üretir (plan başına bir), planı sonraki döneme sarar.
 * Çok gecikmiş planlarda kaçırılan her dönem için ayrı iş emri açılmaz; bir iş emri açılır, plan bugünden sonraya ilerler.
 */
export async function bakimIsEmirleriUret(tx: Tx, firmaId: string, simdi = new Date()): Promise<number> {
  const vadeli = await tx
    .select()
    .from(bakimPlanlari)
    .where(and(eq(bakimPlanlari.aktif, true), sql`${bakimPlanlari.sonrakiTarih} - make_interval(days => ${bakimPlanlari.onceGun}) <= ${simdi.toISOString()}::timestamptz`));
  let uretilen = 0;
  for (const p of vadeli) {
    const varMi = await tx
      .select({ id: arizalar.id })
      .from(arizalar)
      .where(and(eq(arizalar.bakimPlanId, p.id), eq(arizalar.planlananTarih, p.sonrakiTarih)))
      .limit(1);
    if (!varMi.length) {
      const no = await yeniNo(tx, firmaId);
      const [a] = await tx
        .insert(arizalar)
        .values({
          firmaId,
          no,
          tur: "bakim",
          baslik: p.ad,
          aciklama: p.aciklama,
          kategoriId: p.kategoriId,
          konumId: p.konumId,
          ekipmanId: p.ekipmanId,
          oncelik: p.oncelik,
          durum: p.atananKullaniciId ? "atandi" : "acik",
          atananKullaniciId: p.atananKullaniciId,
          planlananTarih: p.sonrakiTarih,
          slaHedefAt: gunSonu(p.sonrakiTarih),
          bakimPlanId: p.id,
          kontrolListesi: p.kontrolListesi.map((m) => ({ madde: m.madde, tamam: false })),
        })
        .returning({ id: arizalar.id });
      await hareket(tx, firmaId, a!.id, null, "olusturma", `Bakım planından otomatik açıldı (planlanan gün ${trGunu(p.sonrakiTarih)})`);
      await bildirimGonder(tx, firmaId, {
        kullaniciId: p.atananKullaniciId,
        baslik: `Bakım zamanı: ${no}`,
        mesaj: `${p.ad} — ${trGunu(p.sonrakiTarih)}`,
        baglanti: `/ariza/${a!.id}`,
      });
      uretilen++;
    }
    let sonraki = periyotEkle(p.sonrakiTarih, p.periyotBirim, p.periyotAralik);
    for (let i = 0; i < 1000 && sonraki.getTime() - p.onceGun * 86_400_000 <= simdi.getTime(); i++) sonraki = periyotEkle(sonraki, p.periyotBirim, p.periyotAralik);
    await tx.update(bakimPlanlari).set({ sonrakiTarih: sonraki, sonUretimAt: simdi }).where(eq(bakimPlanlari.id, p.id));
  }
  return uretilen;
}

/** Süresi (SLA) aşılan açık kayıtlar için bir kez bildirim */
export async function slaUyarilari(tx: Tx, firmaId: string, simdi = new Date()): Promise<number> {
  const asan = await tx
    .update(arizalar)
    .set({ slaUyariAt: simdi })
    .where(and(inArray(arizalar.durum, ACIK_DURUMLAR), lte(arizalar.slaHedefAt, simdi), isNull(arizalar.slaUyariAt), isNull(arizalar.deletedAt)))
    .returning({ id: arizalar.id, no: arizalar.no, baslik: arizalar.baslik, atanan: arizalar.atananKullaniciId });
  for (const a of asan) {
    // Atanan kişiye ve herkese açık bildirim (yöneticiler görsün)
    if (a.atanan) await bildirimGonder(tx, firmaId, { kullaniciId: a.atanan, baslik: `Süre aşıldı: ${a.no}`, mesaj: a.baslik, baglanti: `/ariza/${a.id}` });
    await bildirimGonder(tx, firmaId, { baslik: `Süre aşıldı: ${a.no}`, mesaj: a.baslik, baglanti: `/ariza/${a.id}` });
  }
  return asan.length;
}

/**
 * Zamanlanmış görev: verilen firmalarda bakım iş emri üretimi ve SLA uyarıları. İşi olan firmaların listesi
 * (kiracılar arası sorgu) cron rotasında çıkarılır; burada her firma kendi RLS bağlamında işlenir.
 */
export async function arizaGorevleri(firmaIdleri: string[]): Promise<{ firma: number; isEmri: number; slaUyari: number; hatalar: string[] }> {
  const sonuc = { firma: 0, isEmri: 0, slaUyari: 0, hatalar: [] as string[] };
  for (const firmaId of firmaIdleri) {
    try {
      await kiraciIslemi({ firmaId, kullaniciId: null }, async (tx) => {
        sonuc.isEmri += await bakimIsEmirleriUret(tx, firmaId);
        sonuc.slaUyari += await slaUyarilari(tx, firmaId);
      });
      sonuc.firma++;
    } catch (e) {
      sonuc.hatalar.push(`${firmaId}: ${(e as Error).message}`);
    }
  }
  return sonuc;
}

/** Konum kiracısı / masraf carisi seçimi için */
export async function cariSecenekleri(tx: Tx) {
  return tx.select({ id: cariler.id, unvan: cariler.unvan }).from(cariler).where(isNull(cariler.deletedAt)).orderBy(asc(cariler.unvan)).limit(2000);
}
