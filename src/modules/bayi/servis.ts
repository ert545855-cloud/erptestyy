import "server-only";
import { createHmac } from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { bayiler, belgeler, cariler, kdvOranlari, urunler } from "@/db/schema";
import { env } from "@/lib/env";
import { KullaniciHatasi } from "@/lib/islem";
import { kdvHaricFiyat } from "@/lib/para";
import { sha256 } from "@/lib/sifreleme";
import { bugunIso } from "@/lib/tarih";
import { arkaPlanKiracisi } from "@/modules/kiraci/arka-plan";
import { belgeKaydet } from "@/modules/satis/servis";
import { belgeSemasi } from "@/modules/satis/sema";

export type Bayi = typeof bayiler.$inferSelect;

/** Bağlantı anahtarı bayi kimliği ve sürümünden türetilir: yenilenince eski bağlantı çalışmaz */
export const bayiAnahtari = (id: string, surum: number) => createHmac("sha256", env().ENCRYPTION_KEY).update(`bayi:${id}:${surum}`).digest("base64url").slice(0, 32);
export const bayiAnahtarOzeti = (anahtar: string) => sha256(`bayi:${anahtar}`);
export const bayiAdresi = (b: Pick<Bayi, "id" | "anahtarSurum">) => `${env().APP_URL.replace(/\/$/, "")}/bayi/${bayiAnahtari(b.id, b.anahtarSurum)}`;

export async function bayiListesi(tx: Tx) {
  const r = await tx
    .select({ b: bayiler, unvan: cariler.unvan, telefon: cariler.telefon, eposta: cariler.eposta })
    .from(bayiler)
    .innerJoin(cariler, eq(cariler.id, bayiler.cariId))
    .orderBy(asc(cariler.unvan));
  return r.map((x) => ({ ...x, url: bayiAdresi(x.b) }));
}

export async function bayiKaydet(
  tx: Tx,
  p: { firmaId: string; kullaniciId: string; cariId: string; iskontoYuzde: number; minSiparisKurus: number; stokGizle: boolean; aktif: boolean },
) {
  const [c] = await tx.select({ id: cariler.id, tip: cariler.tip }).from(cariler).where(and(eq(cariler.id, p.cariId), isNull(cariler.deletedAt)));
  if (!c) throw new KullaniciHatasi("Cari bulunamadı.");
  if (c.tip === "tedarikci") throw new KullaniciHatasi("Tedarikçi bayi yapılamaz; carinin tipini müşteri yapın.");
  const deger = { iskontoX100: Math.round(p.iskontoYuzde * 100), minSiparisKurus: p.minSiparisKurus, stokGizle: p.stokGizle, aktif: p.aktif };
  const [mevcut] = await tx.select().from(bayiler).where(eq(bayiler.cariId, p.cariId));
  if (mevcut) {
    await tx.update(bayiler).set(deger).where(eq(bayiler.id, mevcut.id));
    return mevcut.id;
  }
  const id = crypto.randomUUID();
  await tx.insert(bayiler).values({ id, firmaId: p.firmaId, cariId: p.cariId, ...deger, anahtarSurum: 1, anahtarOzeti: bayiAnahtarOzeti(bayiAnahtari(id, 1)), kullaniciId: p.kullaniciId });
  return id;
}

/** Bağlantıyı yeniler (eski bağlantı paylaşıldıysa erişimi keser) */
export async function bayiAnahtarYenile(tx: Tx, id: string) {
  const [b] = await tx.select().from(bayiler).where(eq(bayiler.id, id));
  if (!b) throw new KullaniciHatasi("Bayi bulunamadı.");
  const surum = b.anahtarSurum + 1;
  await tx.update(bayiler).set({ anahtarSurum: surum, anahtarOzeti: bayiAnahtarOzeti(bayiAnahtari(id, surum)) }).where(eq(bayiler.id, id));
}

/** Bayinin göreceği net birim fiyat (KDV hariç, bayi iskontosundan ÖNCE) ve iskontolu fiyat */
export function bayiFiyati(u: { satisFiyatiKurus: number; kdvDahil: boolean; kdvOrani: number }, iskontoX100: number) {
  const liste = u.kdvDahil ? kdvHaricFiyat(u.satisFiyatiKurus, u.kdvOrani) : u.satisFiyatiKurus;
  const net = Math.round((liste * (10_000 - iskontoX100)) / 10_000);
  return { listeKurus: liste, netKurus: net };
}

export type KatalogUrunu = {
  id: string;
  ad: string;
  stokKodu: string;
  gorselUrl: string | null;
  birim: string;
  kdvOrani: number;
  listeKurus: number;
  netKurus: number;
  stok: number | null;
  durum: "var" | "az" | "yok";
};

/** Bayi kataloğu: aktif, fiyatı olan ürünler; arama ve sayfalama */
export async function bayiKatalogu(tx: Tx, b: Bayi, { q = "", sayfa = 1 }: { q?: string; sayfa?: number } = {}): Promise<{ urunler: KatalogUrunu[]; dahaVar: boolean }> {
  const boyut = 48;
  const arama = q.trim().slice(0, 60);
  const r = await tx
    .select({
      id: urunler.id,
      ad: urunler.ad,
      stokKodu: urunler.stokKodu,
      gorselUrl: urunler.gorselUrl,
      satisFiyatiKurus: urunler.satisFiyatiKurus,
      kdvDahil: urunler.kdvDahil,
      kritikStok: urunler.kritikStok,
      kdvOrani: kdvOranlari.oran,
      birim: sql<string>`(select kisaltma from erp.birimler where id = ${urunler.birimId})`,
      stok: sql<string>`coalesce((select sum(h.miktar) from erp.stok_hareketleri h where h.urun_id = "urunler"."id"), 0)`,
    })
    .from(urunler)
    .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
    .where(
      and(
        isNull(urunler.deletedAt),
        eq(urunler.aktif, true),
        sql`${urunler.satisFiyatiKurus} > 0`,
        arama ? or(ilike(urunler.ad, `%${arama}%`), ilike(urunler.stokKodu, `%${arama}%`), eq(urunler.barkod, arama)) : sql`true`,
      ),
    )
    .orderBy(asc(urunler.ad))
    .limit(boyut + 1)
    .offset((Math.max(1, sayfa) - 1) * boyut);
  return {
    dahaVar: r.length > boyut,
    urunler: r.slice(0, boyut).map((u) => {
      const stok = Number(u.stok);
      const kritik = Number(u.kritikStok);
      return {
        id: u.id,
        ad: u.ad,
        stokKodu: u.stokKodu,
        gorselUrl: u.gorselUrl,
        birim: u.birim ?? "ADET",
        kdvOrani: u.kdvOrani,
        ...bayiFiyati(u, b.iskontoX100),
        stok: b.stokGizle ? null : Math.max(0, stok),
        durum: stok <= 0 ? "yok" : kritik > 0 && stok <= kritik ? "az" : "var",
      };
    }),
  };
}

/**
 * Bayi siparişi: firmada taslak satış siparişi açılır (liste fiyatı + bayi iskontosu, KDV hariç).
 * Firma kontrol edip onaylar. Stok ayrılmaz; stokta olmayan ürün de istenebilir (bilgi olarak gösterilir).
 */
export async function bayiSiparisVer(tx: Tx, b: Bayi, kalemler: { urunId: string; miktar: number }[], not: string | null) {
  if (!b.aktif) throw new KullaniciHatasi("Bayi hesabınız pasif.");
  const temiz = kalemler.filter((x) => x.miktar > 0);
  if (temiz.length === 0) throw new KullaniciHatasi("Sepetiniz boş.");
  if (temiz.length > 200) throw new KullaniciHatasi("Bir siparişte en fazla 200 kalem olabilir.");
  const u = await tx
    .select({ id: urunler.id, ad: urunler.ad, stokKodu: urunler.stokKodu, satisFiyatiKurus: urunler.satisFiyatiKurus, kdvDahil: urunler.kdvDahil, kdvOrani: kdvOranlari.oran })
    .from(urunler)
    .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
    .where(and(isNull(urunler.deletedAt), eq(urunler.aktif, true), inArray(urunler.id, temiz.map((x) => x.urunId))));
  const harita = new Map(u.map((x) => [x.id, x]));
  let toplam = 0;
  const satirlar = temiz.map((x) => {
    const p = harita.get(x.urunId);
    if (!p || p.satisFiyatiKurus <= 0) throw new KullaniciHatasi("Sepetteki bir ürün artık satışta değil; sayfayı yenileyin.");
    const f = bayiFiyati(p, b.iskontoX100);
    toplam += Math.round(f.netKurus * x.miktar * (1 + p.kdvOrani / 100));
    return { urunId: p.id, aciklama: `${p.ad} (${p.stokKodu})`, miktar: String(x.miktar), birim: "ADET", birimFiyat: f.listeKurus / 100, iskontoYuzde: b.iskontoX100 / 100, kdvOrani: p.kdvOrani };
  });
  if (toplam < b.minSiparisKurus) throw new KullaniciHatasi(`En az sipariş tutarı ${(b.minSiparisKurus / 100).toLocaleString("tr-TR", { style: "currency", currency: "TRY" })} (KDV dahil).`);
  const k = await arkaPlanKiracisi(tx, b.firmaId, b.kullaniciId);
  const id = await belgeKaydet(
    tx,
    k,
    belgeSemasi.parse({
      tur: "siparis",
      yon: "satis",
      cariId: b.cariId,
      depoId: "",
      tarih: bugunIso(),
      kdvDahilFiyat: false,
      notlar: ["Bayi portalından sipariş", not].filter(Boolean).join(" · ").slice(0, 2000),
      satirlar,
    }),
  );
  const [belge] = await tx.select({ belgeNo: belgeler.belgeNo, toplam: belgeler.genelToplamKurus }).from(belgeler).where(eq(belgeler.id, id));
  return { id, belgeNo: belge!.belgeNo, toplamKurus: belge!.toplam };
}

/** Bayinin hesap özeti: bakiye ve son siparişleri */
export async function bayiOzeti(tx: Tx, b: Bayi) {
  const [bakiye] = (await tx.execute(sql`select coalesce(sum(borc_kurus - alacak_kurus), 0) as b from erp.cari_hareketler where cari_id = ${b.cariId}`)) as unknown as { b: string }[];
  const siparisler = await tx
    .select({ id: belgeler.id, belgeNo: belgeler.belgeNo, tarih: belgeler.tarih, durum: belgeler.durum, tur: belgeler.tur, toplam: belgeler.genelToplamKurus })
    .from(belgeler)
    .where(and(eq(belgeler.cariId, b.cariId), eq(belgeler.yon, "satis"), isNull(belgeler.deletedAt), sql`${belgeler.tur} in ('siparis','fatura')`))
    .orderBy(desc(belgeler.tarih), desc(belgeler.createdAt))
    .limit(15);
  return { bakiyeKurus: Number(bakiye?.b ?? 0), siparisler };
}
