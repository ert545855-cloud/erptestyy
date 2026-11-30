import "server-only";
import tls from "node:tls";
import { and, asc, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { izlenenSiteler, siteKontrolleri } from "@/db/schema";
import { disAdresDogrula } from "@/lib/dis-adres";
import { KullaniciHatasi } from "@/lib/islem";

export const siteSemasi = z.object({
  ad: z.string().trim().min(2, "Ad en az 2 karakter").max(80),
  url: z.string().trim().min(4, "Adres girin").max(500),
  arananMetin: z.string().trim().max(200).optional().transform((v) => v || null),
});

const SITE_LIMITI = 20;

export async function siteListesi(tx: Tx) {
  const siteler = await tx.select().from(izlenenSiteler).where(isNull(izlenenSiteler.deletedAt)).orderBy(asc(izlenenSiteler.ad));
  // Son 24 saat ve 7 gün erişilebilirlik oranı
  const oranlar = await tx
    .select({
      siteId: siteKontrolleri.siteId,
      gun: sql<string>`avg(case when ${siteKontrolleri.basarili} then 1 else 0 end) filter (where ${siteKontrolleri.zaman} > now() - interval '24 hours')`,
      hafta: sql<string>`avg(case when ${siteKontrolleri.basarili} then 1 else 0 end)`,
      ortSure: sql<string>`avg(${siteKontrolleri.sureMs}) filter (where ${siteKontrolleri.basarili} and ${siteKontrolleri.zaman} > now() - interval '24 hours')`,
    })
    .from(siteKontrolleri)
    .where(gte(siteKontrolleri.zaman, sql`now() - interval '7 days'`))
    .groupBy(siteKontrolleri.siteId);
  const h = new Map(oranlar.map((o) => [o.siteId, o]));
  return siteler.map((s) => {
    const o = h.get(s.id);
    return {
      ...s,
      erisim24: o?.gun != null ? Number(o.gun) * 100 : null,
      erisim7: o?.hafta != null ? Number(o.hafta) * 100 : null,
      ortSure24: o?.ortSure != null ? Math.round(Number(o.ortSure)) : null,
    };
  });
}

/** Son 24 saatin kontrolleri (grafik için, eskiden yeniye) */
export async function siteGecmisi(tx: Tx, siteId: string) {
  return tx
    .select({ zaman: siteKontrolleri.zaman, basarili: siteKontrolleri.basarili, sureMs: siteKontrolleri.sureMs, kod: siteKontrolleri.kod, hata: siteKontrolleri.hata })
    .from(siteKontrolleri)
    .where(and(eq(siteKontrolleri.siteId, siteId), gte(siteKontrolleri.zaman, sql`now() - interval '24 hours'`)))
    .orderBy(asc(siteKontrolleri.zaman));
}

export async function siteEkle(tx: Tx, firmaId: string, g: z.output<typeof siteSemasi>) {
  const u = await disAdresDogrula(g.url);
  const [{ n }] = (await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(izlenenSiteler)
    .where(isNull(izlenenSiteler.deletedAt))) as [{ n: number }];
  if (n >= SITE_LIMITI) throw new KullaniciHatasi(`En fazla ${SITE_LIMITI} site izlenebilir.`);
  const [s] = await tx.insert(izlenenSiteler).values({ firmaId, ad: g.ad, url: u.toString(), arananMetin: g.arananMetin }).returning({ id: izlenenSiteler.id });
  return s!.id;
}

export async function siteSil(tx: Tx, id: string) {
  await tx.update(izlenenSiteler).set({ deletedAt: new Date(), aktif: false }).where(eq(izlenenSiteler.id, id));
}

export async function siteAktiflik(tx: Tx, id: string, aktif: boolean) {
  await tx.update(izlenenSiteler).set({ aktif }).where(and(eq(izlenenSiteler.id, id), isNull(izlenenSiteler.deletedAt)));
}

export type KontrolSonucu = { basarili: boolean; kod: number | null; sureMs: number | null; hata: string | null; sslBitis: Date | null };

/** SSL sertifikasının bitiş tarihi (https değilse ya da okunamazsa null) */
function sslBitisi(u: URL): Promise<Date | null> {
  if (u.protocol !== "https:") return Promise.resolve(null);
  return new Promise((coz) => {
    const soket = tls.connect({ host: u.hostname, port: Number(u.port || 443), servername: u.hostname, timeout: 10_000 }, () => {
      const s = soket.getPeerCertificate();
      soket.end();
      coz(s?.valid_to ? new Date(s.valid_to) : null);
    });
    soket.on("error", () => coz(null));
    soket.on("timeout", () => {
      soket.destroy();
      coz(null);
    });
  });
}

/** Siteyi kontrol eder: durum kodu 2xx/3xx, (varsa) aranan metin ve SSL bitiş tarihi */
export async function siteKontrolEt(adres: string, arananMetin: string | null): Promise<KontrolSonucu> {
  let u: URL;
  try {
    u = await disAdresDogrula(adres);
  } catch (e) {
    return { basarili: false, kod: null, sureMs: null, hata: (e as Error).message, sslBitis: null };
  }
  const bas = performance.now();
  const ssl = sslBitisi(u);
  try {
    const r = await fetch(u, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
      headers: { "User-Agent": "SwipeVerseERP-SiteIzleme/1.0 (+https://yigitoperasyon.store)", Accept: "text/html,*/*" },
      cache: "no-store",
    });
    const metin = arananMetin ? (await r.text()).slice(0, 2_000_000) : (await r.body?.cancel().catch(() => undefined), "");
    const sureMs = Math.round(performance.now() - bas);
    let hata: string | null = null;
    if (r.status >= 400) hata = `HTTP ${r.status}`;
    else if (arananMetin && !metin.includes(arananMetin)) hata = `Sayfada "${arananMetin.slice(0, 40)}" bulunamadı`;
    return { basarili: !hata, kod: r.status, sureMs, hata, sslBitis: await ssl };
  } catch (e) {
    const ad = (e as Error).name;
    const neden = ((e as { cause?: { code?: string } }).cause?.code ?? "") as string;
    const hata =
      ad === "TimeoutError" ? "15 saniyede yanıt vermedi" :
      neden === "ENOTFOUND" ? "Alan adı çözümlenemedi" :
      neden === "ECONNREFUSED" ? "Bağlantı reddedildi" :
      /CERT|SSL|TLS/i.test(neden) ? "SSL sertifikası geçersiz" :
      "Bağlantı kurulamadı";
    return { basarili: false, kod: null, sureMs: null, hata, sslBitis: await ssl };
  }
}

/** Kontrol sonucunu yazar; durum değiştiyse eski ve yeni durumu döndürür */
export async function kontrolKaydet(tx: Tx, firmaId: string, siteId: string, eskiDurum: string, s: KontrolSonucu) {
  const yeniDurum = s.basarili ? "ayakta" : "cokmus";
  await tx.insert(siteKontrolleri).values({ firmaId, siteId, basarili: s.basarili, kod: s.kod, sureMs: s.sureMs, hata: s.hata });
  await tx
    .update(izlenenSiteler)
    .set({
      sonDurum: yeniDurum,
      sonKod: s.kod,
      sonSureMs: s.sureMs,
      sonHata: s.hata,
      sonKontrol: new Date(),
      ...(s.sslBitis ? { sslBitis: s.sslBitis } : {}),
      ...(eskiDurum !== yeniDurum ? { durumDegisim: new Date() } : {}),
    })
    .where(eq(izlenenSiteler.id, siteId));
  return { degisti: eskiDurum !== yeniDurum && eskiDurum !== "bilinmiyor", yeniDurum };
}

/** 7 günden eski kontrol kayıtlarını siler */
export async function eskiKontrolleriSil(tx: Tx) {
  await tx.delete(siteKontrolleri).where(lt(siteKontrolleri.zaman, sql`now() - interval '8 days'`));
}

export async function kontrolEdilecekler(tx: Tx) {
  return tx
    .select()
    .from(izlenenSiteler)
    .where(and(eq(izlenenSiteler.aktif, true), isNull(izlenenSiteler.deletedAt)))
    .orderBy(desc(izlenenSiteler.sonKontrol));
}
