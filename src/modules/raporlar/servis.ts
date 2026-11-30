import "server-only";
import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { belgeler, belgeSatirlari, cariler, kasaHareketleri, stokHareketleri, urunler } from "@/db/schema";
import { bugunIso, gunEkle } from "@/lib/tarih";
import { yaslandirma } from "@/modules/cari/servis";

const satisFaturasi = and(
  eq(belgeler.tur, "fatura"),
  eq(belgeler.yon, "satis"),
  eq(belgeler.durum, "onaylandi"),
  isNull(belgeler.deletedAt),
);

export async function anaSayfaOzeti(tx: Tx) {
  const bugun = bugunIso();
  const onIkiAyOnce = `${gunEkle(bugun, -365).slice(0, 7)}-01`;

  const [[gunluk], aylik, kritik, alacaklar, [kasa]] = await Promise.all([
    tx
      .select({
        toplam: sql<number>`coalesce(sum(${belgeler.genelToplamKurus}), 0)::bigint`,
        adet: sql<number>`count(*)::int`,
      })
      .from(belgeler)
      .where(and(satisFaturasi, eq(belgeler.tarih, bugun))),
    tx
      .select({
        ay: sql<string>`to_char(${belgeler.tarih}::date, 'YYYY-MM')`,
        ciro: sql<number>`sum(${belgeler.genelToplamKurus} - ${belgeler.kdvToplamKurus})::bigint`,
      })
      .from(belgeler)
      .where(and(satisFaturasi, gte(belgeler.tarih, onIkiAyOnce)))
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    tx
      .select({
        id: urunler.id,
        ad: urunler.ad,
        stokKodu: urunler.stokKodu,
        kritik: urunler.kritikStok,
        stok: sql<string>`coalesce(sum(${stokHareketleri.miktar}), 0)`,
      })
      .from(urunler)
      .leftJoin(stokHareketleri, eq(stokHareketleri.urunId, urunler.id))
      .where(and(isNull(urunler.deletedAt), eq(urunler.aktif, true), sql`${urunler.kritikStok} > 0`))
      .groupBy(urunler.id)
      .having(sql`coalesce(sum(${stokHareketleri.miktar}), 0) < ${urunler.kritikStok}`)
      .orderBy(sql`coalesce(sum(${stokHareketleri.miktar}), 0) - ${urunler.kritikStok}`)
      .limit(10),
    yaslandirma(tx, bugun),
    tx.select({ toplam: sql<number>`coalesce(sum(${kasaHareketleri.tutarKurus}), 0)::bigint` }).from(kasaHareketleri),
  ]);

  // Son 12 ayı boşluksuz doldur
  const aylar: { ay: string; ciro: number }[] = [];
  const harita = new Map(aylik.map((a) => [a.ay, Number(a.ciro)]));
  const [y, m] = bugun.split("-").map(Number) as [number, number];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const anahtar = d.toISOString().slice(0, 7);
    aylar.push({ ay: anahtar, ciro: harita.get(anahtar) ?? 0 });
  }

  const vadesiGecen = alacaklar
    .map((a) => ({ ...a, gecmis: a.g0_30 + a.g31_60 + a.g61_90 + a.g90_ustu }))
    .filter((a) => a.gecmis > 0)
    .sort((a, b) => b.gecmis - a.gecmis);

  // Bu ayın alış faturaları (KDV hariç) ve son belgeler: ana sayfadaki "bu ay" özeti ve hareket listesi için
  const ayBasi = `${bugun.slice(0, 7)}-01`;
  const [[alis], sonBelgeler] = await Promise.all([
    tx
      .select({ toplam: sql<number>`coalesce(sum(${belgeler.genelToplamKurus} - ${belgeler.kdvToplamKurus}), 0)::bigint` })
      .from(belgeler)
      .where(
        and(
          eq(belgeler.tur, "fatura"),
          eq(belgeler.yon, "alis"),
          eq(belgeler.durum, "onaylandi"),
          isNull(belgeler.deletedAt),
          gte(belgeler.tarih, ayBasi),
        ),
      ),
    tx
      .select({
        id: belgeler.id,
        tur: belgeler.tur,
        yon: belgeler.yon,
        belgeNo: belgeler.belgeNo,
        tarih: belgeler.tarih,
        durum: belgeler.durum,
        tutar: belgeler.genelToplamKurus,
        cari: cariler.unvan,
      })
      .from(belgeler)
      .leftJoin(cariler, eq(cariler.id, belgeler.cariId))
      .where(isNull(belgeler.deletedAt))
      .orderBy(desc(belgeler.createdAt))
      .limit(8),
  ]);

  return {
    buAyAlisKurus: Number(alis?.toplam ?? 0),
    sonBelgeler,
    gunlukSatisKurus: Number(gunluk?.toplam ?? 0),
    gunlukSatisAdedi: gunluk?.adet ?? 0,
    aylikCiro: aylar,
    buAyCiroKurus: aylar.at(-1)?.ciro ?? 0,
    kritikStoklar: kritik,
    vadesiGecenler: vadesiGecen.slice(0, 10),
    vadesiGecenToplamKurus: vadesiGecen.reduce((a, b) => a + b.gecmis, 0),
    kasaToplamKurus: Number(kasa?.toplam ?? 0),
  };
}

export type RaporAraligi = { baslangic: string; bitis: string };

export async function satisRaporu(tx: Tx, r: RaporAraligi, gruplama: "urun" | "musteri" | "gun") {
  const kosul = and(satisFaturasi, gte(belgeler.tarih, r.baslangic), lte(belgeler.tarih, r.bitis));
  if (gruplama === "urun") {
    return tx
      .select({
        anahtar: sql<string>`coalesce(${urunler.ad}, ${belgeSatirlari.aciklama})`,
        miktar: sql<string>`sum(${belgeSatirlari.miktar})`,
        tutarKurus: sql<number>`sum(${belgeSatirlari.tutarKurus})::bigint`,
        kdvKurus: sql<number>`sum(${belgeSatirlari.kdvTutariKurus})::bigint`,
      })
      .from(belgeSatirlari)
      .innerJoin(belgeler, eq(belgeler.id, belgeSatirlari.belgeId))
      .leftJoin(urunler, eq(urunler.id, belgeSatirlari.urunId))
      .where(kosul)
      .groupBy(sql`1`)
      .orderBy(desc(sql`3`));
  }
  if (gruplama === "musteri") {
    return tx
      .select({
        anahtar: sql<string>`coalesce(${cariler.unvan}, '—')`,
        miktar: sql<string>`count(*)::text`,
        tutarKurus: sql<number>`sum(${belgeler.genelToplamKurus} - ${belgeler.kdvToplamKurus})::bigint`,
        kdvKurus: sql<number>`sum(${belgeler.kdvToplamKurus})::bigint`,
      })
      .from(belgeler)
      .leftJoin(cariler, eq(cariler.id, belgeler.cariId))
      .where(kosul)
      .groupBy(sql`1`)
      .orderBy(desc(sql`3`));
  }
  return tx
    .select({
      anahtar: sql<string>`${belgeler.tarih}::text`,
      miktar: sql<string>`count(*)::text`,
      tutarKurus: sql<number>`sum(${belgeler.genelToplamKurus} - ${belgeler.kdvToplamKurus})::bigint`,
      kdvKurus: sql<number>`sum(${belgeler.kdvToplamKurus})::bigint`,
    })
    .from(belgeler)
    .where(kosul)
    .groupBy(sql`1`)
    .orderBy(sql`1`);
}

/** Stok değeri: güncel miktar × alış fiyatı (KDV hariç) */
export async function stokDegeriRaporu(tx: Tx) {
  const satirlar = await tx
    .select({
      id: urunler.id,
      ad: urunler.ad,
      stokKodu: urunler.stokKodu,
      alisFiyatiKurus: urunler.alisFiyatiKurus,
      miktar: sql<string>`coalesce(sum(${stokHareketleri.miktar}), 0)`,
    })
    .from(urunler)
    .leftJoin(stokHareketleri, eq(stokHareketleri.urunId, urunler.id))
    .where(isNull(urunler.deletedAt))
    .groupBy(urunler.id)
    .orderBy(urunler.ad);
  const sonuc = satirlar.map((s) => ({
    ...s,
    degerKurus: Math.round(Number(s.miktar) * s.alisFiyatiKurus),
  }));
  return { satirlar: sonuc, toplamKurus: sonuc.reduce((a, b) => a + Math.max(0, b.degerKurus), 0) };
}

/**
 * Basitleştirilmiş kâr-zarar (brüt kâr):
 *  Net satış (KDV hariç) − Satılan malın maliyeti (satılan miktar × ürünün güncel alış fiyatı)
 *  Alış faturaları ve diğer giderler ayrıca listelenir.
 */
export async function karZararRaporu(tx: Tx, r: RaporAraligi) {
  const aralik = (yon: "satis" | "alis") =>
    and(
      eq(belgeler.tur, "fatura"),
      eq(belgeler.yon, yon),
      eq(belgeler.durum, "onaylandi"),
      isNull(belgeler.deletedAt),
      gte(belgeler.tarih, r.baslangic),
      lte(belgeler.tarih, r.bitis),
    );
  const [[satis], [smm], [alis], [kasaGider]] = await Promise.all([
    tx
      .select({ net: sql<number>`coalesce(sum(${belgeler.genelToplamKurus} - ${belgeler.kdvToplamKurus}), 0)::bigint` })
      .from(belgeler)
      .where(aralik("satis")),
    tx
      .select({
        maliyet: sql<number>`coalesce(sum(round(${belgeSatirlari.miktar} * ${urunler.alisFiyatiKurus})), 0)::bigint`,
      })
      .from(belgeSatirlari)
      .innerJoin(belgeler, eq(belgeler.id, belgeSatirlari.belgeId))
      .innerJoin(urunler, eq(urunler.id, belgeSatirlari.urunId))
      .where(aralik("satis")),
    tx
      .select({ net: sql<number>`coalesce(sum(${belgeler.genelToplamKurus} - ${belgeler.kdvToplamKurus}), 0)::bigint` })
      .from(belgeler)
      .where(aralik("alis")),
    tx
      .select({ toplam: sql<number>`coalesce(-sum(${kasaHareketleri.tutarKurus}), 0)::bigint` })
      .from(kasaHareketleri)
      .where(
        and(
          eq(kasaHareketleri.kaynakTip, "manuel"),
          sql`${kasaHareketleri.tutarKurus} < 0`,
          gte(kasaHareketleri.tarih, r.baslangic),
          lte(kasaHareketleri.tarih, r.bitis),
        ),
      ),
  ]);
  const netSatis = Number(satis?.net ?? 0);
  const maliyet = Number(smm?.maliyet ?? 0);
  const giderler = Number(kasaGider?.toplam ?? 0);
  return {
    netSatisKurus: netSatis,
    satilanMalMaliyetiKurus: maliyet,
    brutKarKurus: netSatis - maliyet,
    brutKarMarji: netSatis ? Math.round(((netSatis - maliyet) / netSatis) * 1000) / 10 : 0,
    alislarKurus: Number(alis?.net ?? 0),
    digerGiderlerKurus: giderler,
    netKarKurus: netSatis - maliyet - giderler,
  };
}
