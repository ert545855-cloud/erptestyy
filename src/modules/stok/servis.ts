import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import {
  birimler,
  depolar,
  depoTransferleri,
  kategoriler,
  kdvOranlari,
  stokHareketleri,
  urunler,
} from "@/db/schema";
import type { OlayToplayici } from "@/eklentiler/olaylar";
import type { Kiraci } from "@/modules/kiraci/baglam";
import type { z } from "zod";
import type { depoSemasi, stokHareketSemasi, transferSemasi, urunSemasi } from "./sema";

export class StokHatasi extends Error {
  constructor(m: string) {
    super(m);
    this.name = "StokHatasi";
  }
}

type B = Pick<Kiraci, "firma" | "kullanici" | "paket">;

/* ----------------------------- Tanımlar ----------------------------- */

export async function tanimlar(tx: Tx) {
  const [b, kdv, kat, dep] = await Promise.all([
    tx.select().from(birimler).orderBy(asc(birimler.ad)),
    tx.select().from(kdvOranlari).where(eq(kdvOranlari.aktif, true)).orderBy(asc(kdvOranlari.oran)),
    tx.select().from(kategoriler).where(isNull(kategoriler.deletedAt)).orderBy(asc(kategoriler.ad)),
    tx
      .select()
      .from(depolar)
      .where(and(isNull(depolar.deletedAt), eq(depolar.aktif, true)))
      .orderBy(desc(depolar.varsayilan), asc(depolar.ad)),
  ]);
  return { birimler: b, kdvOranlari: kdv, kategoriler: kat, depolar: dep };
}

/* ------------------------------ Ürünler ----------------------------- */

const toplamStok = sql<string>`coalesce((select sum(h.miktar) from erp.stok_hareketleri h where h.urun_id = "urunler"."id"), 0)`;

export async function urunListesi(
  tx: Tx,
  p: { arama?: string; kategoriId?: string; kritik?: boolean; sayfa?: number; sayfaBoyutu?: number } = {},
) {
  const boyut = Math.min(p.sayfaBoyutu ?? 50, 500);
  const sayfa = Math.max(1, p.sayfa ?? 1);
  const kosullar = [isNull(urunler.deletedAt)];
  if (p.arama) {
    const a = `%${p.arama.trim()}%`;
    kosullar.push(or(ilike(urunler.ad, a), ilike(urunler.stokKodu, a), ilike(urunler.barkod, a))!);
  }
  if (p.kategoriId) kosullar.push(eq(urunler.kategoriId, p.kategoriId));
  if (p.kritik) kosullar.push(sql`${urunler.kritikStok} > 0 and ${toplamStok} < ${urunler.kritikStok}`);

  const where = and(...kosullar);
  const [satirlar, [toplam]] = await Promise.all([
    tx
      .select({
        id: urunler.id,
        ad: urunler.ad,
        stokKodu: urunler.stokKodu,
        barkod: urunler.barkod,
        satisFiyatiKurus: urunler.satisFiyatiKurus,
        alisFiyatiKurus: urunler.alisFiyatiKurus,
        kdvDahil: urunler.kdvDahil,
        kritikStok: urunler.kritikStok,
        aktif: urunler.aktif,
        kategori: kategoriler.ad,
        birim: birimler.kisaltma,
        kdvOrani: kdvOranlari.oran,
        stok: toplamStok,
      })
      .from(urunler)
      .leftJoin(kategoriler, eq(kategoriler.id, urunler.kategoriId))
      .innerJoin(birimler, eq(birimler.id, urunler.birimId))
      .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
      .where(where)
      .orderBy(asc(urunler.ad))
      .limit(boyut)
      .offset((sayfa - 1) * boyut),
    tx.select({ n: count() }).from(urunler).where(where),
  ]);
  return { satirlar, toplam: toplam?.n ?? 0, sayfa, boyut };
}

export async function urunGetir(tx: Tx, id: string) {
  const [u] = await tx
    .select({
      urun: urunler,
      birim: birimler.kisaltma,
      kdvOrani: kdvOranlari.oran,
      kategori: kategoriler.ad,
    })
    .from(urunler)
    .innerJoin(birimler, eq(birimler.id, urunler.birimId))
    .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
    .leftJoin(kategoriler, eq(kategoriler.id, urunler.kategoriId))
    .where(and(eq(urunler.id, id), isNull(urunler.deletedAt)))
    .limit(1);
  return u ?? null;
}

export async function urunBarkodlaBul(tx: Tx, barkod: string) {
  const [u] = await tx
    .select({
      id: urunler.id,
      ad: urunler.ad,
      stokKodu: urunler.stokKodu,
      barkod: urunler.barkod,
      satisFiyatiKurus: urunler.satisFiyatiKurus,
      kdvDahil: urunler.kdvDahil,
      kdvOrani: kdvOranlari.oran,
      birim: birimler.kisaltma,
    })
    .from(urunler)
    .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
    .innerJoin(birimler, eq(birimler.id, urunler.birimId))
    .where(and(isNull(urunler.deletedAt), eq(urunler.aktif, true), or(eq(urunler.barkod, barkod), eq(urunler.stokKodu, barkod))))
    .limit(1);
  return u ?? null;
}

/** Sıradaki otomatik stok kodu: URN-00001, URN-00002… */
export async function yeniStokKodu(tx: Tx): Promise<string> {
  const [r] = await tx
    .select({ son: sql<number>`coalesce(max((substring(${urunler.stokKodu} from '^URN-(\d{1,9})$'))::int), 0)` })
    .from(urunler);
  return `URN-${String((r?.son ?? 0) + 1).padStart(5, "0")}`;
}

export async function urunKaydet(tx: Tx, k: B, girdi: z.output<typeof urunSemasi>, olay?: OlayToplayici) {
  const g = girdi.stokKodu ? girdi : { ...girdi, stokKodu: await yeniStokKodu(tx) };
  const degerler = {
    ad: g.ad,
    stokKodu: g.stokKodu,
    barkod: g.barkod,
    raf:g.raf, varyant:g.varyant,
    kategoriId: g.kategoriId,
    birimId: g.birimId,
    kdvOraniId: g.kdvOraniId,
    alisFiyatiKurus: g.alisFiyati,
    satisFiyatiKurus: g.satisFiyati,
    kdvDahil: g.kdvDahil,
    kritikStok: g.kritikStok,
    gorselUrl: g.gorselUrl,
    aciklama: g.aciklama,
  };

  // Benzersizlik kontrolleri (Türkçe hata mesajı için; DB'de benzersiz indeks de var)
  const cakisan = await tx
    .select({ id: urunler.id, stokKodu: urunler.stokKodu, barkod: urunler.barkod })
    .from(urunler)
    .where(
      and(
        isNull(urunler.deletedAt),
        or(eq(urunler.stokKodu, g.stokKodu), g.barkod ? eq(urunler.barkod, g.barkod) : sql`false`),
        g.id ? sql`${urunler.id} <> ${g.id}` : sql`true`,
      ),
    )
    .limit(1);
  if (cakisan[0]) {
    throw new StokHatasi(
      cakisan[0].stokKodu === g.stokKodu ? "Bu stok kodu başka bir üründe kullanılıyor" : "Bu barkod başka bir üründe kullanılıyor",
    );
  }

  if (g.id) {
    const [u] = await tx
      .update(urunler)
      .set(degerler)
      .where(and(eq(urunler.id, g.id), eq(urunler.firmaId, k.firma.id), isNull(urunler.deletedAt)))
      .returning({ id: urunler.id });
    if (!u) throw new StokHatasi("Ürün bulunamadı");
    return u.id;
  }

  if (k.paket.urunLimiti !== null) {
    const [{ n }] = (await tx.select({ n: count() }).from(urunler).where(isNull(urunler.deletedAt))) as [{ n: number }];
    if (n >= k.paket.urunLimiti) {
      throw new StokHatasi(`Paketinizin ürün limitine (${k.paket.urunLimiti}) ulaştınız. Paketinizi yükseltin.`);
    }
  }
  const [u] = await tx
    .insert(urunler)
    .values({ ...degerler, firmaId: k.firma.id })
    .returning({ id: urunler.id });
  await olay?.yay(tx, "urun.olusturuldu", { urunId: u!.id, ad: g.ad });
  return u!.id;
}

export async function urunSil(tx: Tx, k: B, id: string) {
  const [u] = await tx
    .update(urunler)
    .set({ deletedAt: new Date(), aktif: false })
    .where(and(eq(urunler.id, id), eq(urunler.firmaId, k.firma.id), isNull(urunler.deletedAt)))
    .returning({ id: urunler.id });
  if (!u) throw new StokHatasi("Ürün bulunamadı");
}

/* --------------------------- Stok hareketleri --------------------------- */

export async function stokBakiyeleri(tx: Tx, urunId: string) {
  return tx
    .select({
      depoId: depolar.id,
      depo: depolar.ad,
      miktar: sql<string>`coalesce(sum(${stokHareketleri.miktar}), 0)`,
    })
    .from(depolar)
    .leftJoin(stokHareketleri, and(eq(stokHareketleri.depoId, depolar.id), eq(stokHareketleri.urunId, urunId)))
    .where(isNull(depolar.deletedAt))
    .groupBy(depolar.id, depolar.ad)
    .orderBy(asc(depolar.ad));
}

async function depoBakiyesi(tx: Tx, urunId: string, depoId: string): Promise<number> {
  const [r] = await tx
    .select({ m: sql<string>`coalesce(sum(${stokHareketleri.miktar}), 0)` })
    .from(stokHareketleri)
    .where(and(eq(stokHareketleri.urunId, urunId), eq(stokHareketleri.depoId, depoId)));
  return Number(r?.m ?? 0);
}

export async function stokHareketleriListesi(
  tx: Tx,
  p: { urunId?: string; depoId?: string; limit?: number } = {},
) {
  const kosul = [];
  if (p.urunId) kosul.push(eq(stokHareketleri.urunId, p.urunId));
  if (p.depoId) kosul.push(eq(stokHareketleri.depoId, p.depoId));
  return tx
    .select({
      id: stokHareketleri.id,
      tarih: stokHareketleri.tarih,
      tip: stokHareketleri.tip,
      miktar: stokHareketleri.miktar,
      aciklama: stokHareketleri.aciklama,
      urun: urunler.ad,
      urunId: urunler.id,
      depo: depolar.ad,
      belgeId: stokHareketleri.belgeId,
    })
    .from(stokHareketleri)
    .innerJoin(urunler, eq(urunler.id, stokHareketleri.urunId))
    .innerJoin(depolar, eq(depolar.id, stokHareketleri.depoId))
    .where(kosul.length ? and(...kosul) : undefined)
    .orderBy(desc(stokHareketleri.tarih), desc(stokHareketleri.createdAt))
    .limit(p.limit ?? 200);
}

/**
 * Manuel stok hareketi. Sayımda girilen değer "sayılan miktar"dır; fark hareket olarak yazılır.
 */
export async function stokHareketiEkle(
  tx: Tx,
  k: B,
  g: z.output<typeof stokHareketSemasi>,
  olay?: OlayToplayici,
) {
  const miktar = Number(g.miktar);
  let isaretli: number;
  switch (g.tip) {
    case "giris":
      isaretli = Math.abs(miktar);
      break;
    case "cikis":
    case "fire":
      isaretli = -Math.abs(miktar);
      break;
    case "sayim": {
      if (miktar < 0) throw new StokHatasi("Sayılan miktar negatif olamaz");
      const mevcut = await depoBakiyesi(tx, g.urunId, g.depoId);
      isaretli = Number((miktar - mevcut).toFixed(3));
      if (isaretli === 0) throw new StokHatasi("Sayılan miktar mevcut stokla aynı; fark yok");
      break;
    }
  }
  if (isaretli === 0) throw new StokHatasi("Miktar sıfır olamaz");
  await tx.insert(stokHareketleri).values({
    firmaId: k.firma.id,
    urunId: g.urunId,
    depoId: g.depoId,
    tip: g.tip,
    miktar: isaretli.toFixed(3),
    birimMaliyetKurus: g.birimMaliyet ?? null,
    aciklama: g.aciklama ?? null,
    kullaniciId: k.kullanici.id,
  });
  await olay?.yay(tx, "stok.hareket", { urunIdleri: [g.urunId] });
}

/** Belge kaynaklı toplu stok hareketi (satış/alış faturası, irsaliye, POS, iade) */
export async function belgeStokHareketleri(
  tx: Tx,
  k: B,
  p: {
    belgeId: string;
    depoId: string;
    tip: "satis" | "alis" | "satis_iade" | "alis_iade";
    satirlar: { urunId: string; miktar: string; birimMaliyetKurus?: number }[];
    tarih?: Date;
  },
  olay?: OlayToplayici,
) {
  const isaret = p.tip === "satis" || p.tip === "alis_iade" ? -1 : 1;
  const degerler = p.satirlar
    .filter((s) => Number(s.miktar) !== 0)
    .map((s) => ({
      firmaId: k.firma.id,
      urunId: s.urunId,
      depoId: p.depoId,
      tip: p.tip,
      miktar: (isaret * Math.abs(Number(s.miktar))).toFixed(3),
      birimMaliyetKurus: s.birimMaliyetKurus ?? null,
      belgeId: p.belgeId,
      kullaniciId: k.kullanici.id,
      tarih: p.tarih ?? new Date(),
    }));
  if (degerler.length === 0) return;
  await tx.insert(stokHareketleri).values(degerler);
  await olay?.yay(tx, "stok.hareket", { urunIdleri: [...new Set(degerler.map((d) => d.urunId))] });
}

export async function depoTransferiYap(
  tx: Tx,
  k: B,
  g: z.output<typeof transferSemasi>,
  olay?: OlayToplayici,
) {
  const dep = await tx
    .select({ id: depolar.id })
    .from(depolar)
    .where(and(inArray(depolar.id, [g.kaynakDepoId, g.hedefDepoId]), isNull(depolar.deletedAt)));
  if (dep.length !== 2) throw new StokHatasi("Depo bulunamadı");

  for (const s of g.satirlar) {
    const mevcut = await depoBakiyesi(tx, s.urunId, g.kaynakDepoId);
    if (mevcut < Number(s.miktar)) {
      const [u] = await tx.select({ ad: urunler.ad }).from(urunler).where(eq(urunler.id, s.urunId));
      throw new StokHatasi(`${u?.ad ?? "Ürün"} için kaynak depoda yeterli stok yok (mevcut: ${mevcut})`);
    }
  }

  const [t] = await tx
    .insert(depoTransferleri)
    .values({
      firmaId: k.firma.id,
      kaynakDepoId: g.kaynakDepoId,
      hedefDepoId: g.hedefDepoId,
      aciklama: g.aciklama ?? null,
      kullaniciId: k.kullanici.id,
    })
    .returning({ id: depoTransferleri.id });

  await tx.insert(stokHareketleri).values(
    g.satirlar.flatMap((s) => [
      {
        firmaId: k.firma.id,
        urunId: s.urunId,
        depoId: g.kaynakDepoId,
        tip: "transfer_cikis" as const,
        miktar: (-Math.abs(Number(s.miktar))).toFixed(3),
        transferId: t!.id,
        aciklama: g.aciklama ?? null,
        kullaniciId: k.kullanici.id,
      },
      {
        firmaId: k.firma.id,
        urunId: s.urunId,
        depoId: g.hedefDepoId,
        tip: "transfer_giris" as const,
        miktar: Math.abs(Number(s.miktar)).toFixed(3),
        transferId: t!.id,
        aciklama: g.aciklama ?? null,
        kullaniciId: k.kullanici.id,
      },
    ]),
  );
  await olay?.yay(tx, "stok.hareket", { urunIdleri: g.satirlar.map((s) => s.urunId) });
  return t!.id;
}

/* ------------------------------- Depolar ------------------------------- */

export async function depoKaydet(tx: Tx, k: B, g: z.output<typeof depoSemasi>) {
  if (g.id) {
    await tx
      .update(depolar)
      .set({ kod: g.kod, ad: g.ad, adres: g.adres })
      .where(and(eq(depolar.id, g.id), eq(depolar.firmaId, k.firma.id)));
    return g.id;
  }
  if (k.paket.depoLimiti !== null) {
    const [r] = await tx.select({ n: count() }).from(depolar).where(isNull(depolar.deletedAt));
    if ((r?.n ?? 0) >= k.paket.depoLimiti) {
      throw new StokHatasi("Çoklu depo İşletme paketinde kullanılabilir. Paketinizi yükseltin.");
    }
  }
  const [d] = await tx
    .insert(depolar)
    .values({ firmaId: k.firma.id, kod: g.kod, ad: g.ad, adres: g.adres })
    .returning({ id: depolar.id });
  return d!.id;
}

export async function kategoriEkle(tx: Tx, k: B, ad: string, ustKategoriId: string | null) {
  const [c] = await tx
    .insert(kategoriler)
    .values({ firmaId: k.firma.id, ad, ustKategoriId })
    .returning({ id: kategoriler.id });
  return c!.id;
}

/** Varsayılan depo (yoksa ilk depo) */
export async function varsayilanDepo(tx: Tx): Promise<string> {
  const [d] = await tx
    .select({ id: depolar.id })
    .from(depolar)
    .where(isNull(depolar.deletedAt))
    .orderBy(desc(depolar.varsayilan), asc(depolar.createdAt))
    .limit(1);
  if (!d) throw new StokHatasi("Tanımlı depo yok");
  return d.id;
}
