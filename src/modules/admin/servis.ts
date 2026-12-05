import "server-only";
import { and, asc, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { sistemIslemi } from "@/db";
import { abonelikler, adminErisimKayitlari, firmalar, firmaTalepleri, kullanicilar, paketler, uyelikler } from "@/db/schema";
import { kurusaCevir } from "@/lib/para";

/**
 * SÜPER ADMİN servisleri — RLS dışında (sistemIslemi) çalışır.
 * Her çağrının başında süperAdminGerekli() ile yetki doğrulanmalıdır (src/app/admin/yetki.ts).
 */

export class AdminHatasi extends Error {
  constructor(m: string) {
    super(m);
    this.name = "KullaniciHatasi";
  }
}

export async function adminOzet() {
  return sistemIslemi(async (tx) => {
    const [sayilar] = await tx.execute<{ toplam: number; aktif: number; deneme: number; gecikmede: number; salt_okunur: number; askida: number }>(sql`
      select count(*)::int as toplam,
             count(*) filter (where a.durum = 'aktif')::int as aktif,
             count(*) filter (where a.durum = 'deneme')::int as deneme,
             count(*) filter (where a.durum = 'gecikmede')::int as gecikmede,
             count(*) filter (where a.durum = 'salt_okunur')::int as salt_okunur,
             count(*) filter (where f.durum = 'askida')::int as askida
        from erp.firmalar f left join erp.abonelikler a on a.firma_id = f.id
       where f.deleted_at is null`) as unknown as [{ toplam: number; aktif: number; deneme: number; gecikmede: number; salt_okunur: number; askida: number }];
    // MRR: aktif + gecikmedeki abonelikler; yıllıklar /12
    const [mrr] = (await tx.execute(sql`
      select coalesce(sum(case when a.periyot = 'yillik' then p.yillik_fiyat_kurus / 12 else p.aylik_fiyat_kurus end), 0)::bigint as mrr
        from erp.abonelikler a join erp.paketler p on p.id = a.paket_id
       where a.durum in ('aktif','gecikmede') and a.iptal_at is null`)) as unknown as [{ mrr: number }];
    const denemeBitenler = await tx
      .select({ id: firmalar.id, ad: firmalar.ad, slug: firmalar.altAlanAdi, bitis: abonelikler.denemeBitis })
      .from(abonelikler)
      .innerJoin(firmalar, eq(firmalar.id, abonelikler.firmaId))
      .where(and(eq(abonelikler.durum, "deneme"), sql`${abonelikler.denemeBitis} < now() + interval '7 days'`))
      .orderBy(asc(abonelikler.denemeBitis))
      .limit(20);
    const talepler = await tx
      .select({ id: firmaTalepleri.id, tip: firmaTalepleri.tip, durum: firmaTalepleri.durum, tarih: firmaTalepleri.createdAt, firma: firmalar.ad, firmaId: firmalar.id })
      .from(firmaTalepleri)
      .innerJoin(firmalar, eq(firmalar.id, firmaTalepleri.firmaId))
      .where(eq(firmaTalepleri.durum, "beklemede"))
      .orderBy(desc(firmaTalepleri.createdAt))
      .limit(20);
    const [donusum] = await tx.execute<{onizleme:number;kayit:number;paylasim:number}>(sql`select count(*)::int onizleme,count(firma_id)::int kayit,count(ilk_paylasim)::int paylasim from erp.vitrin_donusum where olusturma>=now()-interval '30 days'`);
    return { donusum, sayilar: sayilar!, mrrKurus: Number(mrr?.mrr ?? 0), denemeBitenler, talepler };
  });
}

export async function firmaListesi(arama?: string) {
  return sistemIslemi((tx) =>
    tx
      .select({
        id: firmalar.id,
        ad: firmalar.ad,
        slug: firmalar.altAlanAdi,
        durum: firmalar.durum,
        eposta: firmalar.eposta,
        olusturma: firmalar.createdAt,
        abonelik: abonelikler.durum,
        periyot: abonelikler.periyot,
        paket: paketler.ad,
        denemeBitis: abonelikler.denemeBitis,
        kullaniciSayisi: sql<number>`(select count(*)::int from erp.uyelikler u where u.firma_id = "firmalar"."id" and u.aktif)`,
      })
      .from(firmalar)
      .leftJoin(abonelikler, eq(abonelikler.firmaId, firmalar.id))
      .leftJoin(paketler, eq(paketler.id, abonelikler.paketId))
      .where(and(isNull(firmalar.deletedAt), arama ? or(ilike(firmalar.ad, `%${arama}%`), ilike(firmalar.altAlanAdi, `%${arama}%`), ilike(firmalar.eposta, `%${arama}%`)) : undefined))
      .orderBy(desc(firmalar.createdAt))
      .limit(500),
  );
}

export async function firmaDetayi(id: string) {
  return sistemIslemi(async (tx) => {
    const [f] = await tx
      .select({ firma: firmalar, abonelik: abonelikler, paket: paketler })
      .from(firmalar)
      .leftJoin(abonelikler, eq(abonelikler.firmaId, firmalar.id))
      .leftJoin(paketler, eq(paketler.id, abonelikler.paketId))
      .where(eq(firmalar.id, id));
    if (!f) return null;
    const uyeler = await tx
      .select({ ad: kullanicilar.name, eposta: kullanicilar.email, aktif: uyelikler.aktif })
      .from(uyelikler)
      .innerJoin(kullanicilar, eq(kullanicilar.id, uyelikler.kullaniciId))
      .where(eq(uyelikler.firmaId, id));
    const erisimler = await tx
      .select({ admin: kullanicilar.name, sebep: adminErisimKayitlari.sebep, baslangic: adminErisimKayitlari.baslangic, ip: adminErisimKayitlari.ip })
      .from(adminErisimKayitlari)
      .innerJoin(kullanicilar, eq(kullanicilar.id, adminErisimKayitlari.adminId))
      .where(eq(adminErisimKayitlari.firmaId, id))
      .orderBy(desc(adminErisimKayitlari.baslangic))
      .limit(50);
    const tumPaketler = await tx.select({ id: paketler.id, ad: paketler.ad, kod: paketler.kod }).from(paketler).orderBy(asc(paketler.sira));
    return { ...f, uyeler, erisimler, paketler: tumPaketler };
  });
}

export async function firmaDurumDegistir(adminId: string, firmaId: string, durum: "aktif" | "askida" | "salt_okunur", sebep: string | null) {
  await sistemIslemi((tx) => tx.update(firmalar).set({ durum, askiyaAlmaSebebi: durum === "askida" ? sebep : null }).where(eq(firmalar.id, firmaId)), adminId);
}

export async function denemeUzat(adminId: string, firmaId: string, gun: number) {
  if (!Number.isInteger(gun) || gun < 1 || gun > 90) throw new AdminHatasi("Gün 1-90 arası olmalı");
  await sistemIslemi(async (tx) => {
    await tx
      .update(abonelikler)
      .set({
        durum: "deneme",
        denemeBitis: sql`greatest(coalesce(${abonelikler.denemeBitis}, now()), now()) + make_interval(days => ${gun})`,
        sonUyariAt: null,
      })
      .where(eq(abonelikler.firmaId, firmaId));
    await tx.update(firmalar).set({ durum: "aktif" }).where(and(eq(firmalar.id, firmaId), eq(firmalar.durum, "salt_okunur")));
  }, adminId);
}

/** Paketi değiştirir; ödeme bekleyen firmayı (havale vb. ile ödeyen) aktif eder */
export async function paketAta(adminId: string, firmaId: string, paketId: string) {
  await sistemIslemi(
    (tx) =>
      tx
        .update(abonelikler)
        .set({ paketId, durum: sql`CASE WHEN ${abonelikler.durum} = 'odeme_bekliyor' THEN 'aktif'::erp.abonelik_durumu ELSE ${abonelikler.durum} END` })
        .where(eq(abonelikler.firmaId, firmaId)),
    adminId,
  );
}

/** Destek için görüntüleme modu: erişim kaydı oluşturur (1 saat), çerez ile etkinleşir */
export async function goruntulemeBaslat(adminId: string, firmaId: string, sebep: string, ip: string | null) {
  if (sebep.trim().length < 5) throw new AdminHatasi("Erişim sebebini yazın (en az 5 karakter)");
  return sistemIslemi(async (tx) => {
    const [f] = await tx.select({ slug: firmalar.altAlanAdi }).from(firmalar).where(eq(firmalar.id, firmaId));
    if (!f) throw new AdminHatasi("Firma bulunamadı");
    await tx.insert(adminErisimKayitlari).values({ adminId, firmaId, sebep: sebep.trim(), ip, bitis: new Date(Date.now() + 3_600_000) });
    return f.slug;
  }, adminId);
}

export const paketSemasi = z.object({
  id: z.string().uuid(),
  ad: z.string().trim().min(2),
  aylik: z.string().transform((v) => kurusaCevir(v)),
  yillik: z.string().transform((v) => kurusaCevir(v)),
  kullaniciLimiti: z.string().transform((v) => (v.trim() === "" ? null : Number(v))),
  urunLimiti: z.string().transform((v) => (v.trim() === "" ? null : Number(v))),
  iyzicoAylik: z.string().trim().transform((v) => v || null),
  iyzicoYillik: z.string().trim().transform((v) => v || null),
  aktif: z.preprocess((v) => v === "on", z.boolean()),
});

export async function paketGuncelle(adminId: string, g: z.output<typeof paketSemasi>) {
  await sistemIslemi(
    (tx) =>
      tx
        .update(paketler)
        .set({
          ad: g.ad,
          aylikFiyatKurus: g.aylik,
          yillikFiyatKurus: g.yillik,
          kullaniciLimiti: g.kullaniciLimiti,
          urunLimiti: g.urunLimiti,
          iyzicoAylikPlanRef: g.iyzicoAylik,
          iyzicoYillikPlanRef: g.iyzicoYillik,
          aktif: g.aktif,
        })
        .where(eq(paketler.id, g.id)),
    adminId,
  );
}

export async function paketListesi() {
  return sistemIslemi((tx) => tx.select().from(paketler).orderBy(asc(paketler.sira)));
}

export async function talepGuncelle(adminId: string, id: string, durum: "tamamlandi" | "iptal") {
  await sistemIslemi((tx) => tx.update(firmaTalepleri).set({ durum, tamamlandiAt: new Date() }).where(eq(firmaTalepleri.id, id)), adminId);
}
