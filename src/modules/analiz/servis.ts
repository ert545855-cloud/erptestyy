import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { cariHareketler, cariler, eticaretSiparisleri, kasaHareketleri, kasaHesaplari, tahsilatOdemeler, urunler } from "@/db/schema";
import { KullaniciHatasi } from "@/lib/islem";
import { bugunIso, gunEkle } from "@/lib/tarih";
import { belgeKaydet } from "@/modules/satis/servis";
import { belgeSemasi } from "@/modules/satis/sema";

type B = Parameters<typeof belgeKaydet>[1];
const satir = <T,>(r: unknown) => r as unknown as T[];

/* =============================== STOK TAHMİNİ =============================== */

export type StokTahmini = {
  urunId: string;
  ad: string;
  stokKodu: string;
  stok: number;
  satilan: number;
  gunlukHiz: number;
  kalanGun: number | null;
  oneri: number;
  durum: "tukendi" | "kritik" | "yakin" | "iyi";
  kritikStok: number;
  alisFiyatiKurus: number;
  kdvOrani: number;
  tedarikciId: string | null;
  tedarikci: string | null;
};

/**
 * Son `gun` günün satış hızına göre ürünlerin kaç gün sonra biteceğini tahmin eder ve `hedefGun` yetecek
 * kadar sipariş önerir. Satışı olmayan ama kritik seviyenin altındaki ürünler de listelenir.
 */
export async function stokTahmini(tx: Tx, { gun = 30, hedefGun = 30 }: { gun?: number; hedefGun?: number } = {}): Promise<StokTahmini[]> {
  const r = satir<{
    id: string;
    ad: string;
    stok_kodu: string;
    kritik_stok: string;
    alis_fiyati_kurus: number;
    kdv: number;
    stok: string;
    satilan: string;
    tedarikci_id: string | null;
  }>(
    await tx.execute(sql`
      select u.id, u.ad, u.stok_kodu, u.kritik_stok, u.alis_fiyati_kurus, ko.oran as kdv,
        coalesce((select sum(h.miktar) from erp.stok_hareketleri h where h.urun_id = u.id), 0) as stok,
        coalesce((select -sum(h.miktar) from erp.stok_hareketleri h
                  where h.urun_id = u.id and h.tip in ('satis', 'satis_iade') and h.tarih > now() - make_interval(days => ${gun})), 0) as satilan,
        (select b.cari_id from erp.belge_satirlari bs join erp.belgeler b on b.id = bs.belge_id
          where bs.urun_id = u.id and b.yon = 'alis' and b.deleted_at is null and b.cari_id is not null
          order by b.tarih desc, b.created_at desc limit 1) as tedarikci_id
      from erp.urunler u
      join erp.kdv_oranlari ko on ko.id = u.kdv_orani_id
      where u.deleted_at is null and u.aktif`),
  );
  const tedarikciIdleri = [...new Set(r.map((x) => x.tedarikci_id).filter((x): x is string => !!x))];
  const adlar = new Map(
    tedarikciIdleri.length
      ? (await tx.select({ id: cariler.id, unvan: cariler.unvan }).from(cariler).where(inArray(cariler.id, tedarikciIdleri))).map((c) => [c.id, c.unvan])
      : [],
  );
  const sonuc: StokTahmini[] = [];
  for (const x of r) {
    const stok = Number(x.stok);
    const satilan = Math.max(0, Number(x.satilan));
    const kritik = Number(x.kritik_stok);
    const hiz = satilan / gun;
    if (hiz <= 0 && !(kritik > 0 && stok <= kritik)) continue;
    const kalanGun = hiz > 0 ? Math.max(0, stok) / hiz : null;
    const hizOnerisi = Math.ceil(hiz * hedefGun - stok);
    const kritikOnerisi = kritik > 0 && stok <= kritik ? Math.ceil(kritik * 2 - stok) : 0;
    const durum: StokTahmini["durum"] =
      stok <= 0 ? "tukendi" : (kalanGun !== null && kalanGun <= 7) || (kritik > 0 && stok <= kritik) ? "kritik" : kalanGun !== null && kalanGun <= hedefGun ? "yakin" : "iyi";
    sonuc.push({
      urunId: x.id,
      ad: x.ad,
      stokKodu: x.stok_kodu,
      stok,
      satilan,
      gunlukHiz: Math.round(hiz * 100) / 100,
      kalanGun: kalanGun === null ? null : Math.floor(kalanGun),
      oneri: Math.max(0, hizOnerisi, kritikOnerisi),
      durum,
      kritikStok: kritik,
      alisFiyatiKurus: x.alis_fiyati_kurus,
      kdvOrani: x.kdv,
      tedarikciId: x.tedarikci_id,
      tedarikci: x.tedarikci_id ? (adlar.get(x.tedarikci_id) ?? null) : null,
    });
  }
  const sira = { tukendi: 0, kritik: 1, yakin: 2, iyi: 3 };
  return sonuc.sort((a, b) => sira[a.durum] - sira[b.durum] || (a.kalanGun ?? 1e9) - (b.kalanGun ?? 1e9));
}

/**
 * Seçilen ürünler için tedarikçi başına bir taslak alış siparişi açar (son alış fiyatından, KDV hariç).
 * Döndürür: oluşturulan belge kimlikleri.
 */
export async function satinAlmaTaslaklari(tx: Tx, k: B, kalemler: { urunId: string; tedarikciId: string; miktar: number }[]): Promise<string[]> {
  const gecerli = kalemler.filter((x) => x.miktar > 0);
  if (gecerli.length === 0) throw new KullaniciHatasi("Sipariş verilecek ürün seçin.");
  const urunBilgi = await tx
    .select({ id: urunler.id, ad: urunler.ad, stokKodu: urunler.stokKodu, alis: urunler.alisFiyatiKurus, kdv: sql<number>`(select oran from erp.kdv_oranlari where id = ${urunler.kdvOraniId})` })
    .from(urunler)
    .where(and(inArray(urunler.id, gecerli.map((x) => x.urunId)), isNull(urunler.deletedAt)));
  const harita = new Map(urunBilgi.map((u) => [u.id, u]));
  const gruplar = new Map<string, typeof gecerli>();
  for (const x of gecerli) gruplar.set(x.tedarikciId, [...(gruplar.get(x.tedarikciId) ?? []), x]);
  const idler: string[] = [];
  for (const [cariId, liste] of gruplar) {
    idler.push(
      await belgeKaydet(
        tx,
        k,
        belgeSemasi.parse({
          tur: "siparis",
          yon: "alis",
          cariId,
          depoId: "",
          tarih: bugunIso(),
          kdvDahilFiyat: false,
          notlar: "Stok tahmininden oluşturulan taslak sipariş",
          satirlar: liste.map((x) => {
            const u = harita.get(x.urunId);
            if (!u) throw new KullaniciHatasi("Ürün bulunamadı");
            return { urunId: u.id, aciklama: `${u.ad} (${u.stokKodu})`, miktar: String(x.miktar), birim: "ADET", birimFiyat: u.alis / 100, iskontoYuzde: 0, kdvOrani: Number(u.kdv) };
          }),
        }),
      ),
    );
  }
  return idler;
}

/* =============================== NAKİT AKIŞI =============================== */

type AcikKalem = { cariId: string; unvan: string; vade: string; tutar: number; belgeId: string | null };

/**
 * Carilerin açık kalemleri (FIFO): ödemeler en eski faturaları kapatır. Bakiye müşteri lehine ise
 * kalanlar tahsil edilecek alacaktır, tedarikçi lehine ise ödenecek borçtur.
 */
async function acikKalemler(tx: Tx): Promise<{ alacaklar: AcikKalem[]; borclar: AcikKalem[] }> {
  const r = await tx
    .select({
      cariId: cariHareketler.cariId,
      unvan: cariler.unvan,
      tip: cariHareketler.tip,
      vade: sql<string>`coalesce(${cariHareketler.vadeTarihi}, ${cariHareketler.tarih})`,
      borc: cariHareketler.borcKurus,
      alacak: cariHareketler.alacakKurus,
      belgeId: cariHareketler.belgeId,
    })
    .from(cariHareketler)
    .innerJoin(cariler, eq(cariler.id, cariHareketler.cariId))
    .where(isNull(cariler.deletedAt))
    .orderBy(cariHareketler.cariId, sql`coalesce(${cariHareketler.vadeTarihi}, ${cariHareketler.tarih})`);
  const gruplar = new Map<string, typeof r>();
  for (const x of r) gruplar.set(x.cariId, [...(gruplar.get(x.cariId) ?? []), x]);
  const alacaklar: AcikKalem[] = [];
  const borclar: AcikKalem[] = [];
  for (const [cariId, h] of gruplar) {
    const topBorc = h.reduce((t, x) => t + x.borc, 0);
    const topAlacak = h.reduce((t, x) => t + x.alacak, 0);
    const fifo = (alan: "borc" | "alacak", kapatan: number, hedef: AcikKalem[]) => {
      for (const x of h) {
        const tutar = x[alan];
        if (tutar <= 0) continue;
        const kapanan = Math.min(kapatan, tutar);
        kapatan -= kapanan;
        if (tutar - kapanan > 0) hedef.push({ cariId, unvan: x.unvan, vade: x.vade, tutar: tutar - kapanan, belgeId: x.belgeId });
      }
    };
    if (topBorc > topAlacak) fifo("borc", topAlacak, alacaklar);
    else if (topAlacak > topBorc) fifo("alacak", topBorc, borclar);
  }
  return { alacaklar, borclar };
}

const IPTAL_IADE = ["Cancelled", "Returned", "UnSupplied", "CANCELLED", "cancelled", "refunded", "failed", "Split"];

export type NakitKalemi = { tarih: string; tur: "alacak" | "borc" | "cek_alinan" | "cek_verilen" | "hakedis"; aciklama: string; tutar: number };

/**
 * Önümüzdeki `gun` günün nakit akışı tahmini: kasa/banka bakiyesinden başlar; vadesi gelen alacaklar, borçlar,
 * portföydeki çekler ve pazaryeri hakedişleri günlere dağıtılır. Vadesi geçmiş alacaklar iyimser olmamak için
 * tahmine katılmaz (ayrıca gösterilir); vadesi geçmiş borçlar bugüne yazılır.
 */
export async function nakitAkisi(tx: Tx, gun = 90) {
  const bugun = bugunIso();
  const son = gunEkle(bugun, gun);
  const [acilis] = await tx
    .select({ t: sql<number>`coalesce(sum(${kasaHareketleri.tutarKurus}), 0)::bigint` })
    .from(kasaHareketleri)
    .innerJoin(kasaHesaplari, eq(kasaHesaplari.id, kasaHareketleri.hesapId))
    .where(isNull(kasaHesaplari.deletedAt));
  const acilisKurus = Number(acilis?.t ?? 0);

  const { alacaklar, borclar } = await acikKalemler(tx);
  // Pazaryeri siparişlerinin faturaları alıcıdan değil kanaldan tahsil edilir: hakediş olarak sayılır
  const kanalBelgeleri = new Set(
    (await tx.select({ b: eticaretSiparisleri.belgeId }).from(eticaretSiparisleri).where(sql`${eticaretSiparisleri.belgeId} is not null`)).map((x) => x.b!),
  );
  const kalemler: NakitKalemi[] = [];
  let gecikmisAlacak = 0;
  let gecikmisBorc = 0;
  for (const a of alacaklar) {
    if (a.belgeId && kanalBelgeleri.has(a.belgeId)) continue;
    if (a.vade < bugun) gecikmisAlacak += a.tutar;
    else if (a.vade <= son) kalemler.push({ tarih: a.vade, tur: "alacak", aciklama: a.unvan, tutar: a.tutar });
  }
  for (const b of borclar) {
    if (b.vade < bugun) gecikmisBorc += b.tutar;
    if (b.vade <= son) kalemler.push({ tarih: b.vade < bugun ? bugun : b.vade, tur: "borc", aciklama: b.unvan, tutar: -b.tutar });
  }
  const cekler = await tx
    .select({ yon: tahsilatOdemeler.yon, tutar: tahsilatOdemeler.tutarKurus, vade: tahsilatOdemeler.cekVade, no: tahsilatOdemeler.cekNo, unvan: cariler.unvan })
    .from(tahsilatOdemeler)
    .innerJoin(cariler, eq(cariler.id, tahsilatOdemeler.cariId))
    .where(
      and(
        eq(tahsilatOdemeler.yontem, "cek"),
        isNull(tahsilatOdemeler.kasaHesapId),
        isNull(tahsilatOdemeler.deletedAt),
        sql`${tahsilatOdemeler.cekVade} between ${bugun} and ${son}`,
      ),
    );
  for (const c of cekler) {
    kalemler.push({
      tarih: c.vade!,
      tur: c.yon === "tahsilat" ? "cek_alinan" : "cek_verilen",
      aciklama: `${c.unvan} · çek ${c.no ?? ""}`.trim(),
      tutar: c.yon === "tahsilat" ? c.tutar : -c.tutar,
    });
  }
  const hakedisler = await tx
    .select({
      tarih: eticaretSiparisleri.hakedisTarihi,
      tutar: sql<number>`coalesce(${eticaretSiparisleri.hakedisKurus}, ${eticaretSiparisleri.toplamKurus})`,
      no: eticaretSiparisleri.uzakNo,
      magaza: sql<string>`(select ad from erp.eticaret_magazalari m where m.id = ${eticaretSiparisleri.magazaId})`,
    })
    .from(eticaretSiparisleri)
    .where(
      and(
        sql`${eticaretSiparisleri.durum} <> 'hata'`,
        sql`${eticaretSiparisleri.hakedisTarihi} between ${bugun} and ${son}`,
        sql`coalesce(${eticaretSiparisleri.uzakDurum}, '') not in (${sql.join(IPTAL_IADE.map((x) => sql`${x}`), sql`, `)})`,
      ),
    );
  // Aynı gün ve mağazanın hakedişleri tek kalemde gösterilir
  const hk = new Map<string, NakitKalemi>();
  for (const h of hakedisler) {
    const anahtar = `${h.tarih}|${h.magaza}`;
    const v = hk.get(anahtar) ?? { tarih: h.tarih!, tur: "hakedis" as const, aciklama: `${h.magaza} hakedişi`, tutar: 0 };
    v.tutar += Number(h.tutar);
    hk.set(anahtar, v);
  }
  kalemler.push(...hk.values());
  kalemler.sort((a, b) => a.tarih.localeCompare(b.tarih) || b.tutar - a.tutar);

  // Günlük seri
  const gunler: { tarih: string; giris: number; cikis: number; bakiye: number }[] = [];
  let bakiye = acilisKurus;
  let enDusuk = { tarih: bugun, bakiye: acilisKurus };
  let ilkEksi: string | null = null;
  let i = 0;
  for (let g = 0; g <= gun; g++) {
    const tarih = gunEkle(bugun, g);
    let giris = 0;
    let cikis = 0;
    while (i < kalemler.length && kalemler[i]!.tarih === tarih) {
      const t = kalemler[i]!.tutar;
      if (t >= 0) giris += t;
      else cikis -= t;
      i++;
    }
    bakiye += giris - cikis;
    if (bakiye < enDusuk.bakiye) enDusuk = { tarih, bakiye };
    if (bakiye < 0 && !ilkEksi) ilkEksi = tarih;
    gunler.push({ tarih, giris, cikis, bakiye });
  }
  const toplam = (tur: NakitKalemi["tur"][]) => kalemler.filter((k) => tur.includes(k.tur)).reduce((t, k) => t + k.tutar, 0);
  return {
    acilisKurus,
    kapanisKurus: bakiye,
    gunler,
    kalemler,
    ozet: {
      alacak: toplam(["alacak", "cek_alinan"]),
      hakedis: toplam(["hakedis"]),
      borc: -toplam(["borc", "cek_verilen"]),
    },
    gecikmisAlacak,
    gecikmisBorc,
    enDusuk,
    ilkEksi,
  };
}

/* =============================== NET KÂR (KANALLAR) =============================== */

export type KanalKari = {
  magazaId: string;
  platform: string;
  magaza: string;
  siparis: number;
  iade: number;
  ciroKurus: number;
  gelirKurus: number;
  maliyetKurus: number;
  komisyonKurus: number;
  kargoKurus: number;
  hizmetKurus: number;
  netKurus: number;
  marj: number;
  tahminiSiparis: number;
  maliyetsizSatir: number;
};
export type UrunKari = { urunId: string; ad: string; adet: number; gelirKurus: number; maliyetKurus: number; kesintiKurus: number; netKurus: number; marj: number };

/** Kesintiler KDV dahil tutulur; rapor KDV hariç çalışır (komisyon/kargo faturalarının KDV'si indirilebilir) */
const kdvsiz = (kurus: number) => Math.round(kurus / 1.2);

/**
 * Pazaryeri ve web siparişlerinin gerçek kârlılığı: KDV hariç gelirden ürün maliyeti (alış fiyatı), komisyon,
 * kargo ve hizmet bedeli düşülür. İptal/iade siparişte gelir ve maliyet sıfırlanır, kargo kaybı kalır.
 * Ürün kârında sipariş kesintileri satırlara tutarları oranında dağıtılır.
 */
export async function netKar(tx: Tx, r: { baslangic: string; bitis: string }) {
  const satirlar = satir<{
    id: string;
    no: string;
    magaza_id: string;
    platform: string;
    magaza: string;
    uzak_durum: string | null;
    toplam_kurus: number;
    komisyon_kurus: number;
    kargo_kurus: number;
    hizmet_kurus: number;
    kesinti_kaynagi: string;
    urun_id: string | null;
    urun: string | null;
    miktar: string | null;
    tutar_kurus: number | null;
    alis_fiyati_kurus: number | null;
  }>(
    await tx.execute(sql`
      select es.id, coalesce(es.uzak_no, es.uzak_id) no, es.magaza_id, m.platform, m.ad as magaza, es.uzak_durum, es.toplam_kurus, es.komisyon_kurus, es.kargo_kurus,
             es.hizmet_kurus, es.kesinti_kaynagi, bs.urun_id, coalesce(u.ad, bs.aciklama) as urun, bs.miktar, bs.tutar_kurus, u.alis_fiyati_kurus
      from erp.eticaret_siparisleri es
      join erp.eticaret_magazalari m on m.id = es.magaza_id
      left join erp.belge_satirlari bs on bs.belge_id = es.belge_id
      left join erp.urunler u on u.id = bs.urun_id
      where es.durum <> 'hata'
        and (coalesce(es.tarih, es.created_at) at time zone 'Europe/Istanbul')::date between ${r.baslangic}::date and ${r.bitis}::date
      order by coalesce(es.tarih,es.created_at) desc,es.id`),
  );
  const siparisler = new Map<string, typeof satirlar>();
  for (const s of satirlar) siparisler.set(s.id, [...(siparisler.get(s.id) ?? []), s]);

  const detaylar: {id:string;no:string;magaza:string;gelir:number;maliyet:number;komisyon:number;kargo:number;hizmet:number;gercek:boolean;eksik:boolean}[]=[];
  const kanallar = new Map<string, KanalKari>();
  const urunler_ = new Map<string, UrunKari>();
  for (const [, liste] of siparisler) {
    const ilk = liste[0]!;
    const iade = IPTAL_IADE.includes(ilk.uzak_durum ?? "");
    const k =
      kanallar.get(ilk.magaza_id) ??
      ({
        magazaId: ilk.magaza_id,
        platform: ilk.platform,
        magaza: ilk.magaza,
        siparis: 0,
        iade: 0,
        ciroKurus: 0,
        gelirKurus: 0,
        maliyetKurus: 0,
        komisyonKurus: 0,
        kargoKurus: 0,
        hizmetKurus: 0,
        netKurus: 0,
        marj: 0,
        tahminiSiparis: 0,
        maliyetsizSatir: 0,
      } satisfies KanalKari);
    k.siparis++;
    if (ilk.kesinti_kaynagi === "tahmini") k.tahminiSiparis++;
    const satirToplam = liste.reduce((t, s) => t + (s.tutar_kurus ?? 0), 0);
    const gelir = iade ? 0 : satirToplam || kdvsiz(ilk.toplam_kurus);
    let maliyet = 0;
    for (const s of liste) {
      if (!s.urun_id || iade) continue;
      if (!s.alis_fiyati_kurus) k.maliyetsizSatir++;
      maliyet += Math.round(Number(s.miktar ?? 0) * (s.alis_fiyati_kurus ?? 0));
    }
    const komisyon = iade ? 0 : kdvsiz(ilk.komisyon_kurus);
    const kargo = kdvsiz(ilk.kargo_kurus);
    const hizmet = iade ? 0 : kdvsiz(ilk.hizmet_kurus);
    if(detaylar.length<100) detaylar.push({id:ilk.id,no:ilk.no,magaza:ilk.magaza,gelir,maliyet,komisyon,kargo,hizmet,gercek:ilk.kesinti_kaynagi==="gercek",eksik:!iade && liste.some(s=>!s.urun_id || !s.alis_fiyati_kurus)});
    if (iade) k.iade++;
    else k.ciroKurus += ilk.toplam_kurus;
    k.gelirKurus += gelir;
    k.maliyetKurus += maliyet;
    k.komisyonKurus += komisyon;
    k.kargoKurus += kargo;
    k.hizmetKurus += hizmet;
    k.netKurus += gelir - maliyet - komisyon - kargo - hizmet;
    kanallar.set(ilk.magaza_id, k);

    if (iade || satirToplam <= 0) continue;
    const kesinti = komisyon + kargo + hizmet;
    for (const s of liste) {
      if (!s.urun_id || !s.tutar_kurus) continue;
      const pay = s.tutar_kurus / satirToplam;
      const u = urunler_.get(s.urun_id) ?? { urunId: s.urun_id, ad: s.urun ?? "", adet: 0, gelirKurus: 0, maliyetKurus: 0, kesintiKurus: 0, netKurus: 0, marj: 0 };
      const m = Math.round(Number(s.miktar ?? 0) * (s.alis_fiyati_kurus ?? 0));
      const kes = Math.round(kesinti * pay);
      u.adet += Number(s.miktar ?? 0);
      u.gelirKurus += s.tutar_kurus;
      u.maliyetKurus += m;
      u.kesintiKurus += kes;
      u.netKurus += s.tutar_kurus - m - kes;
      urunler_.set(s.urun_id, u);
    }
  }
  const marj = (net: number, gelir: number) => (gelir ? Math.round((net / gelir) * 1000) / 10 : 0);
  const kanalListesi = [...kanallar.values()].map((k) => ({ ...k, marj: marj(k.netKurus, k.gelirKurus) })).sort((a, b) => b.gelirKurus - a.gelirKurus);
  const urunListesi = [...urunler_.values()].map((u) => ({ ...u, marj: marj(u.netKurus, u.gelirKurus) }));
  const toplam = kanalListesi.reduce(
    (t, k) => ({
      siparis: t.siparis + k.siparis,
      gelirKurus: t.gelirKurus + k.gelirKurus,
      maliyetKurus: t.maliyetKurus + k.maliyetKurus,
      kesintiKurus: t.kesintiKurus + k.komisyonKurus + k.kargoKurus + k.hizmetKurus,
      netKurus: t.netKurus + k.netKurus,
    }),
    { siparis: 0, gelirKurus: 0, maliyetKurus: 0, kesintiKurus: 0, netKurus: 0 },
  );
  return {
    detaylar, kanallar: kanalListesi,
    enKarli: [...urunListesi].sort((a, b) => b.netKurus - a.netKurus).slice(0, 15),
    zararEden: urunListesi.filter((u) => u.netKurus < 0).sort((a, b) => a.netKurus - b.netKurus).slice(0, 15),
    toplam: { ...toplam, marj: marj(toplam.netKurus, toplam.gelirKurus) },
  };
}
