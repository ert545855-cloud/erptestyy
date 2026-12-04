import "server-only";
import { and, asc, count, desc, eq, ilike, isNull, or, sql, inArray } from "drizzle-orm";
import type { z } from "zod";
import type { Tx } from "@/db";
import {
  belgeler,
  belgeSatirlari,
  cariHareketler,
  cariler,
  kasaHareketleri,
  stokHareketleri,
  urunler,
  kdvOranlari,
  birimler,
  tahsilatOdemeler,
} from "@/db/schema";
import type { OlayToplayici } from "@/eklentiler/olaylar";
import type { Kiraci } from "@/modules/kiraci/baglam";
import { bolYuvarla, kdvHaricFiyat, miktarBin, satirHesapla } from "@/lib/para";
import { bugunIso, gunEkle } from "@/lib/tarih";
import { belgeStokHareketleri, varsayilanDepo } from "@/modules/stok/servis";
import { riskKontrol, tahsilatOdemeKaydet } from "@/modules/cari/servis";
import { BELGE_ONEKLERI, SONRAKI_TUR, type belgeSatiriSemasi, type belgeSemasi, type posSemasi } from "./sema";

export class BelgeHatasi extends Error {
  constructor(m: string) {
    super(m);
    this.name = "BelgeHatasi";
  }
}
type B = Pick<Kiraci, "firma" | "kullanici" | "paket">;
type Tur = "teklif" | "siparis" | "irsaliye" | "fatura";
type Yon = "satis" | "alis";

/* ------------------------------ Hesaplama ------------------------------ */

export function satirlariHesapla(satirlar: z.output<typeof belgeSatiriSemasi>[], kdvDahilFiyat: boolean) {
  let araToplam = 0;
  let iskonto = 0;
  let kdvToplam = 0;
  const hesaplanan = satirlar.map((s, i) => {
    const net = kdvDahilFiyat ? kdvHaricFiyat(s.birimFiyat, s.kdvOrani) : s.birimFiyat;
    const iskontoX100 = Math.round(s.iskontoYuzde * 100);
    const h = satirHesapla({ miktarBin: miktarBin(s.miktar), birimFiyatKurus: net, iskontoX100, kdvOrani: s.kdvOrani });
    araToplam += h.brutKurus;
    iskonto += h.iskontoKurus;
    kdvToplam += h.kdvKurus;
    return {
      sira: i + 1,
      urunId: s.urunId,
      aciklama: s.aciklama,
      miktar: s.miktar,
      birim: s.birim,
      birimFiyatKurus: net,
      iskontoYuzdeX100: iskontoX100,
      kdvOrani: s.kdvOrani,
      tutarKurus: h.tutarKurus,
      kdvTutariKurus: h.kdvKurus,
    };
  });
  return {
    satirlar: hesaplanan,
    araToplamKurus: araToplam,
    iskontoKurus: iskonto,
    kdvToplamKurus: kdvToplam,
    genelToplamKurus: araToplam - iskonto + kdvToplam,
  };
}

export async function belgeNoUret(tx: Tx, tur: Tur, yon: Yon, tarih: string): Promise<string> {
  const yil = Number(tarih.slice(0, 4));
  const r = await tx.execute<{ no: number }>(
    sql`select erp.sonraki_belge_no(${tur}::erp.belge_turu, ${yon}::erp.belge_yonu, ${yil}) as no`,
  );
  const no = Number((r as unknown as { no: number }[])[0]!.no);
  return `${BELGE_ONEKLERI[`${yon}:${tur}`]}${yil}${String(no).padStart(9, "0")}`;
}

/* ------------------------------ Sorgular ------------------------------ */

export async function belgeListesi(
  tx: Tx,
  p: { tur?: Tur; yon?: Yon; durum?: string; arama?: string; cariId?: string; sayfa?: number; sayfaBoyutu?: number },
) {
  const boyut = Math.min(p.sayfaBoyutu ?? 50, 500);
  const sayfa = Math.max(1, p.sayfa ?? 1);
  const kosul = [isNull(belgeler.deletedAt)];
  if (p.tur) kosul.push(eq(belgeler.tur, p.tur));
  if (p.yon) kosul.push(eq(belgeler.yon, p.yon));
  if (p.cariId) kosul.push(eq(belgeler.cariId, p.cariId));
  if (p.durum) kosul.push(sql`${belgeler.durum} = ${p.durum}`);
  if (p.arama) {
    const a = `%${p.arama.trim()}%`;
    kosul.push(or(ilike(belgeler.belgeNo, a), ilike(cariler.unvan, a))!);
  }
  const where = and(...kosul);
  const [satirlar, [t]] = await Promise.all([
    tx
      .select({
        id: belgeler.id,
        tur: belgeler.tur,
        yon: belgeler.yon,
        belgeNo: belgeler.belgeNo,
        tarih: belgeler.tarih,
        vadeTarihi: belgeler.vadeTarihi,
        durum: belgeler.durum,
        genelToplamKurus: belgeler.genelToplamKurus,
        posSatisi: belgeler.posSatisi,
        cari: cariler.unvan,
        cariId: cariler.id,
      })
      .from(belgeler)
      .leftJoin(cariler, eq(cariler.id, belgeler.cariId))
      .where(where)
      .orderBy(desc(belgeler.tarih), desc(belgeler.createdAt))
      .limit(boyut)
      .offset((sayfa - 1) * boyut),
    tx.select({ n: count() }).from(belgeler).leftJoin(cariler, eq(cariler.id, belgeler.cariId)).where(where),
  ]);
  return { satirlar, toplam: t?.n ?? 0, sayfa, boyut };
}

export async function belgeDetay(tx: Tx, id: string) {
  const [b] = await tx
    .select({ belge: belgeler, cari: cariler })
    .from(belgeler)
    .leftJoin(cariler, eq(cariler.id, belgeler.cariId))
    .where(and(eq(belgeler.id, id), isNull(belgeler.deletedAt)))
    .limit(1);
  if (!b) return null;
  const [satirlar, turetilen, kaynak] = await Promise.all([
    tx.select().from(belgeSatirlari).where(eq(belgeSatirlari.belgeId, id)).orderBy(asc(belgeSatirlari.sira)),
    tx
      .select({ id: belgeler.id, tur: belgeler.tur, belgeNo: belgeler.belgeNo, durum: belgeler.durum })
      .from(belgeler)
      .where(and(eq(belgeler.kaynakBelgeId, id), isNull(belgeler.deletedAt))),
    b.belge.kaynakBelgeId
      ? tx
          .select({ id: belgeler.id, tur: belgeler.tur, belgeNo: belgeler.belgeNo })
          .from(belgeler)
          .where(eq(belgeler.id, b.belge.kaynakBelgeId))
      : Promise.resolve([]),
  ]);
  return { ...b.belge, cari: b.cari, satirlar, turetilen, kaynak: kaynak[0] ?? null };
}

/* ------------------------------ Yazma ------------------------------ */

export async function belgeKaydet(tx: Tx, k: B, g: z.output<typeof belgeSemasi>) {
  const [c] = await tx
    .select({ id: cariler.id })
    .from(cariler)
    .where(and(eq(cariler.id, g.cariId), isNull(cariler.deletedAt)));
  if (!c) throw new BelgeHatasi("Cari bulunamadı");

  if (g.tur !== "teklif" && !k.paket.moduller.includes("satis")) {
    throw new BelgeHatasi("Satış ve satın alma modülü paketinizde yok");
  }
  const h = satirlariHesapla(g.satirlar, g.kdvDahilFiyat);
  const baslik = {
    cariId: g.cariId,
    depoId: g.depoId,
    tarih: g.tarih,
    vadeTarihi: g.vadeTarihi,
    notlar: g.notlar,
    araToplamKurus: h.araToplamKurus,
    iskontoKurus: h.iskontoKurus,
    kdvToplamKurus: h.kdvToplamKurus,
    genelToplamKurus: h.genelToplamKurus,
  };

  let belgeId: string;
  if (g.id) {
    const [mevcut] = await tx
      .select({ durum: belgeler.durum })
      .from(belgeler)
      .where(and(eq(belgeler.id, g.id), isNull(belgeler.deletedAt)));
    if (!mevcut) throw new BelgeHatasi("Belge bulunamadı");
    if (mevcut.durum !== "taslak") throw new BelgeHatasi("Yalnızca taslak belgeler düzenlenebilir");
    await tx.update(belgeler).set(baslik).where(and(eq(belgeler.id, g.id), eq(belgeler.firmaId, k.firma.id)));
    await tx.delete(belgeSatirlari).where(eq(belgeSatirlari.belgeId, g.id));
    belgeId = g.id;
  } else {
    const belgeNo = await belgeNoUret(tx, g.tur, g.yon, g.tarih);
    const [b] = await tx
      .insert(belgeler)
      .values({ ...baslik, firmaId: k.firma.id, tur: g.tur, yon: g.yon, belgeNo, kullaniciId: k.kullanici.id })
      .returning({ id: belgeler.id });
    belgeId = b!.id;
  }
  await tx.insert(belgeSatirlari).values(h.satirlar.map((s) => ({ ...s, firmaId: k.firma.id, belgeId })));
  return belgeId;
}

/** Zincirde (kaynak belgelerde) onaylı irsaliye var mı? Varsa fatura tekrar stok düşmez. */
async function zincirdeIrsaliyeVar(tx: Tx, kaynakId: string | null): Promise<boolean> {
  let id = kaynakId;
  for (let i = 0; id && i < 10; i++) {
    const [b] = await tx
      .select({ tur: belgeler.tur, kaynak: belgeler.kaynakBelgeId })
      .from(belgeler)
      .where(eq(belgeler.id, id));
    if (!b) return false;
    if (b.tur === "irsaliye") return true;
    id = b.kaynak;
  }
  return false;
}

export async function belgeOnayla(tx: Tx, k: B, id: string, olay?: OlayToplayici) {
  const d = await belgeDetay(tx, id);
  if (!d) throw new BelgeHatasi("Belge bulunamadı");
  if (d.durum !== "taslak") throw new BelgeHatasi("Yalnızca taslak belgeler onaylanabilir");

  if (d.yon === "satis" && d.cariId && (d.tur === "siparis" || d.tur === "fatura")) {
    const risk = await riskKontrol(tx, d.cariId, d.genelToplamKurus);
    if (risk) throw new BelgeHatasi(risk);
  }

  const stokSatirlari = d.satirlar
    .filter((s): s is typeof s & { urunId: string } => !!s.urunId)
    .map((s) => ({ urunId: s.urunId, miktar: s.miktar, birimMaliyetKurus: d.yon === "alis" ? s.birimFiyatKurus : undefined }));

  const stokHareketEtsin =
    d.tur === "irsaliye" || (d.tur === "fatura" && !(await zincirdeIrsaliyeVar(tx, d.kaynakBelgeId)));
  if (stokHareketEtsin && stokSatirlari.length) {
    await belgeStokHareketleri(
      tx,
      k,
      { belgeId: id, depoId: d.depoId ?? (await varsayilanDepo(tx)), tip: d.yon, satirlar: stokSatirlari },
      olay,
    );
  }

  if (d.tur === "fatura" && d.cariId) {
    const vade = d.vadeTarihi ?? gunEkle(d.tarih, d.cari?.vadeGun ?? 0);
    await tx.insert(cariHareketler).values({
      firmaId: k.firma.id,
      cariId: d.cariId,
      tip: d.yon === "satis" ? "satis_faturasi" : "alis_faturasi",
      tarih: d.tarih,
      vadeTarihi: vade,
      borcKurus: d.yon === "satis" ? d.genelToplamKurus : 0,
      alacakKurus: d.yon === "alis" ? d.genelToplamKurus : 0,
      belgeId: id,
      aciklama: `${d.belgeNo} numaralı ${d.yon === "satis" ? "satış" : "alış"} faturası`,
      kullaniciId: k.kullanici.id,
    });
  }

  await tx.update(belgeler).set({ durum: "onaylandi" }).where(and(eq(belgeler.id, id), eq(belgeler.firmaId, k.firma.id)));
  await olay?.yay(tx, "belge.onaylandi", {
    belgeId: id,
    tur: d.tur,
    yon: d.yon,
    belgeNo: d.belgeNo,
    cariId: d.cariId,
    genelToplamKurus: d.genelToplamKurus,
  });
}

/** Teklif → sipariş → irsaliye → fatura dönüşümü. Yeni belge taslak olarak açılır. */
export async function belgeDonustur(tx: Tx, k: B, id: string, hedef: "siparis" | "irsaliye" | "fatura") {
  const d = await belgeDetay(tx, id);
  if (!d) throw new BelgeHatasi("Belge bulunamadı");
  if (!SONRAKI_TUR[d.tur]?.includes(hedef)) throw new BelgeHatasi("Bu dönüşüm yapılamaz");
  if (d.durum === "iptal" || d.durum === "donusturuldu") throw new BelgeHatasi("Bu belge zaten dönüştürülmüş veya iptal");
  if (d.tur !== "teklif" && d.durum !== "onaylandi") throw new BelgeHatasi("Önce belgeyi onaylayın");

  const tarih = bugunIso();
  const belgeNo = await belgeNoUret(tx, hedef, d.yon, tarih);
  const [yeni] = await tx
    .insert(belgeler)
    .values({
      firmaId: k.firma.id,
      tur: hedef,
      yon: d.yon,
      belgeNo,
      cariId: d.cariId,
      depoId: d.depoId,
      tarih,
      vadeTarihi: hedef === "fatura" ? gunEkle(tarih, d.cari?.vadeGun ?? 0) : null,
      kaynakBelgeId: id,
      araToplamKurus: d.araToplamKurus,
      iskontoKurus: d.iskontoKurus,
      kdvToplamKurus: d.kdvToplamKurus,
      genelToplamKurus: d.genelToplamKurus,
      notlar: d.notlar,
      kullaniciId: k.kullanici.id,
    })
    .returning({ id: belgeler.id });
  await tx.insert(belgeSatirlari).values(
    d.satirlar.map((s) => ({
      firmaId: k.firma.id,
      belgeId: yeni!.id,
      sira: s.sira,
      urunId: s.urunId,
      aciklama: s.aciklama,
      miktar: s.miktar,
      birim: s.birim,
      birimFiyatKurus: s.birimFiyatKurus,
      iskontoYuzdeX100: s.iskontoYuzdeX100,
      kdvOrani: s.kdvOrani,
      tutarKurus: s.tutarKurus,
      kdvTutariKurus: s.kdvTutariKurus,
    })),
  );
  await tx.update(belgeler).set({ durum: "donusturuldu" }).where(and(eq(belgeler.id, id), eq(belgeler.firmaId, k.firma.id)));
  return yeni!.id;
}

/**
 * İptal: onaylı belgenin stok, cari ve kasa etkileri TERS KAYITLA geri alınır
 * (defterler değiştirilemez). Taslak doğrudan iptal edilir.
 */
export async function belgeIptal(tx: Tx, k: B, id: string, olay?: OlayToplayici) {
  await tx.execute(sql`select id from erp.belgeler where id=${id} for update`);
  const d = await belgeDetay(tx, id);
  if (!d) throw new BelgeHatasi("Belge bulunamadı");
  if (d.durum === "iptal") throw new BelgeHatasi("Belge zaten iptal");
  if (d.turetilen.some((t) => t.durum !== "iptal")) {
    throw new BelgeHatasi("Bu belgeden türetilmiş belgeler var; önce onları iptal edin");
  }

  if (d.tur === "siparis" && d.yon === "satis") {
    const [magaza] = await tx.execute<{odeme_linki_id:string|null}>(sql`
      select odeme_linki_id from erp.magaza_siparisleri where belge_id=${id} for update`);
    if (magaza) {
      const [iade] = await tx.execute(sql`select 1 from erp.magaza_iadeleri where belge_id=${id} and durum<>'Reddedildi' limit 1`);
      if (iade) throw new BelgeHatasi("İade veya değişim kaydı olan sipariş iade merkezinden yönetilir.");
      const [gonderi] = await tx.execute(sql`select 1 from erp.cj_gonderileri where belge_id=${id} and durum <> 'Reddedildi'`);
      if (gonderi) throw new BelgeHatasi("CJ gönderisini kontrol edin. İletilmiş sipariş tedarikçi mutabakatı gerektirir.");
      if (magaza.odeme_linki_id) {
        const [odeme] = await tx.execute(sql`select durum,saglayici_token from erp.odeme_linkleri where id=${magaza.odeme_linki_id} for update`);
        if (odeme?.durum === "odendi" || odeme?.saglayici_token)
          throw new BelgeHatasi("Bu siparişin kart işlemi var. İptal için önce ödeme mutabakatı gerekir.");
        await tx.execute(sql`update erp.odeme_linkleri set durum='iptal' where id=${magaza.odeme_linki_id} and durum='bekliyor'`);
      }
      await tx.execute(sql`update erp.magaza_urunleri m set
        kaynak_kalan=case when m.kaynak_kalan is not null then least(m.kaynak_stok,m.kaynak_kalan+l.miktar) end,
        miktar=m.miktar+case when l.tedarik_ref is null then l.miktar else 0 end,
        tedarik_stok=m.tedarik_stok+case when l.tedarik_ref=m.tedarik_ref then l.miktar else 0 end
        from erp.magaza_kalemleri l where l.belge_id=${id} and m.urun_id=l.urun_id and m.firma_id=l.firma_id`);
    }
  }

  if (d.durum === "onaylandi") {
    const stok = await tx.select().from(stokHareketleri).where(eq(stokHareketleri.belgeId, id));
    if (stok.length) {
      await tx.insert(stokHareketleri).values(
        stok.map((s) => ({
          firmaId: k.firma.id,
          urunId: s.urunId,
          depoId: s.depoId,
          tip: (s.tip === "satis" ? "satis_iade" : s.tip === "alis" ? "alis_iade" : s.tip) as typeof s.tip,
          miktar: (-Number(s.miktar)).toFixed(3),
          belgeId: id,
          aciklama: `${d.belgeNo} iptali`,
          kullaniciId: k.kullanici.id,
        })),
      );
      await olay?.yay(tx, "stok.hareket", { urunIdleri: [...new Set(stok.map((s) => s.urunId))] });
    }
    const cari = await tx.select().from(cariHareketler).where(eq(cariHareketler.belgeId, id));
    if (cari.length) {
      await tx.insert(cariHareketler).values(
        cari.map((c) => ({
          firmaId: k.firma.id,
          cariId: c.cariId,
          tip: "duzeltme" as const,
          tarih: bugunIso(),
          borcKurus: c.alacakKurus,
          alacakKurus: c.borcKurus,
          belgeId: id,
          aciklama: `${d.belgeNo} iptali`,
          kullaniciId: k.kullanici.id,
        })),
      );
    }
    const kasa = await tx.select().from(kasaHareketleri).where(eq(kasaHareketleri.kaynakId, id));
    if (kasa.length) {
      await tx.insert(kasaHareketleri).values(
        kasa.map((h) => ({
          firmaId: k.firma.id,
          hesapId: h.hesapId,
          tarih: bugunIso(),
          tutarKurus: -h.tutarKurus,
          kaynakTip: "iptal",
          kaynakId: id,
          aciklama: `${d.belgeNo} iptali`,
          kullaniciId: k.kullanici.id,
        })),
      );
    }
  }
  if (d.posSatisi) {
    const bagli = await tx
      .select({ id: cariHareketler.tahsilatOdemeId })
      .from(cariHareketler)
      .where(and(eq(cariHareketler.belgeId, id), sql`${cariHareketler.tahsilatOdemeId} is not null`));
    const idler = bagli.map((b) => b.id).filter((x): x is string => !!x);
    if (idler.length) {
      await tx.update(tahsilatOdemeler).set({ deletedAt: new Date() }).where(inArray(tahsilatOdemeler.id, idler));
    }
  }
  await tx.update(belgeler).set({ durum: "iptal" }).where(and(eq(belgeler.id, id), eq(belgeler.firmaId, k.firma.id)));
  // Kaynak belge "dönüştürüldü" ise tekrar kullanılabilir hale getir
  if (d.kaynakBelgeId) {
    await tx
      .update(belgeler)
      .set({ durum: sql`case when ${belgeler.tur} = 'teklif' then 'taslak'::erp.belge_durumu else 'onaylandi'::erp.belge_durumu end` })
      .where(and(eq(belgeler.id, d.kaynakBelgeId), eq(belgeler.durum, "donusturuldu")));
  }
  await olay?.yay(tx, "belge.iptal", { belgeId: id, belgeNo: d.belgeNo });
}

/* ------------------------------ POS ------------------------------ */

async function perakendeCari(tx: Tx, k: B): Promise<string> {
  const [c] = await tx
    .select({ id: cariler.id })
    .from(cariler)
    .where(and(eq(cariler.kod, "PERAKENDE"), isNull(cariler.deletedAt)))
    .limit(1);
  if (c) return c.id;
  const [y] = await tx
    .insert(cariler)
    .values({ firmaId: k.firma.id, kod: "PERAKENDE", unvan: "Perakende Müşteri", tip: "musteri" })
    .returning({ id: cariler.id });
  return y!.id;
}

/**
 * Hızlı satış: tek işlemde onaylı satış faturası + stok düşümü + cari borç + tahsilat + kasa girişi.
 */
export async function posSatis(tx: Tx, k: B, g: z.output<typeof posSemasi>, olay?: OlayToplayici) {
  // İnternetsiz kuyruktan tekrar gelen satış: ilk kayıt döndürülür
  if (g.istemciAnahtari) {
    const [onceki] = await tx
      .select({ id: belgeler.id, belgeNo: belgeler.belgeNo, toplam: belgeler.genelToplamKurus })
      .from(belgeler)
      .where(eq(belgeler.istemciAnahtari, g.istemciAnahtari));
    if (onceki) return { belgeId: onceki.id, belgeNo: onceki.belgeNo, toplamKurus: onceki.toplam, paraUstuKurus: 0, tekrar: true as const };
  }
  const urunIdleri = [...new Set(g.sepet.map((s) => s.urunId))];
  const urunBilgi = await tx
    .select({
      id: urunler.id,
      ad: urunler.ad,
      kdv: kdvOranlari.oran,
      birim: birimler.kisaltma,
      satisFiyatiKurus: urunler.satisFiyatiKurus,
      kdvDahil: urunler.kdvDahil,
    })
    .from(urunler)
    .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
    .innerJoin(birimler, eq(birimler.id, urunler.birimId))
    .where(and(inArray(urunler.id, urunIdleri), isNull(urunler.deletedAt)));
  const harita = new Map(urunBilgi.map((u) => [u.id, u]));
  if (harita.size !== urunIdleri.length) throw new BelgeHatasi("Sepette bulunamayan ürün var");

  const cariId = g.cariId ?? (await perakendeCari(tx, k));
  // Kasada yapıldığı gün (internetsiz satış sonradan gönderildiyse); geleceğe ya da 7 günden eskiye izin verilmez
  const bugun = bugunIso();
  const satisGunu = g.satisZamani ? new Date(new Date(g.satisZamani).getTime() + 3 * 3600_000).toISOString().slice(0, 10) : bugun;
  const tarih = satisGunu <= bugun && satisGunu >= gunEkle(bugun, -7) ? satisGunu : bugun;
  const h = satirlariHesapla(
    g.sepet.map((s) => {
      const u = harita.get(s.urunId)!;
      return {
        urunId: s.urunId,
        aciklama: u.ad,
        miktar: s.miktar,
        birim: u.birim,
        // Fiyat her zaman sunucudaki ürün kartından alınır (istemci fiyatına güvenilmez)
        birimFiyat: posFiyati({ satisFiyatiKurus: u.satisFiyatiKurus, kdvDahil: u.kdvDahil, kdvOrani: u.kdv }),
        iskontoYuzde: s.iskontoYuzde,
        kdvOrani: u.kdv,
      };
    }),
    true,
  );

  const belgeNo = await belgeNoUret(tx, "fatura", "satis", tarih);
  const [b] = await tx
    .insert(belgeler)
    .values({
      firmaId: k.firma.id,
      tur: "fatura",
      yon: "satis",
      belgeNo,
      cariId,
      depoId: g.depoId,
      tarih,
      vadeTarihi: tarih,
      durum: "onaylandi",
      araToplamKurus: h.araToplamKurus,
      iskontoKurus: h.iskontoKurus,
      kdvToplamKurus: h.kdvToplamKurus,
      genelToplamKurus: h.genelToplamKurus,
      posSatisi: true,
      istemciAnahtari: g.istemciAnahtari ?? null,
      kullaniciId: k.kullanici.id,
    })
    .returning({ id: belgeler.id });
  const belgeId = b!.id;
  await tx.insert(belgeSatirlari).values(h.satirlar.map((s) => ({ ...s, firmaId: k.firma.id, belgeId })));

  await belgeStokHareketleri(
    tx,
    k,
    { belgeId, depoId: g.depoId, tip: "satis", satirlar: h.satirlar.map((s) => ({ urunId: s.urunId!, miktar: s.miktar })) },
    olay,
  );
  await tx.insert(cariHareketler).values({
    firmaId: k.firma.id,
    cariId,
    tip: "satis_faturasi",
    tarih,
    vadeTarihi: tarih,
    borcKurus: h.genelToplamKurus,
    belgeId,
    aciklama: `${belgeNo} hızlı satış`,
    kullaniciId: k.kullanici.id,
  });
  await tahsilatOdemeKaydet(
    tx,
    k,
    {
      cariId,
      yon: "tahsilat",
      yontem: g.odemeYontemi,
      tutar: h.genelToplamKurus,
      tarih,
      kasaHesapId: g.kasaHesapId,
      cekNo: null,
      cekVade: null,
      aciklama: `${belgeNo} hızlı satış tahsilatı`,
    },
    olay,
    belgeId,
  );
  await olay?.yay(tx, "pos.satis", { belgeId, belgeNo, genelToplamKurus: h.genelToplamKurus });

  const paraUstu = g.alinan && g.alinan > h.genelToplamKurus ? g.alinan - h.genelToplamKurus : 0;
  return { belgeId, belgeNo, toplamKurus: h.genelToplamKurus, paraUstuKurus: paraUstu, tekrar: false as const };
}

/** İnternetsiz POS için ürün kataloğu (tarayıcıda saklanır; fiyatlar sunucuda yeniden hesaplanır) */
export async function posKatalogu(tx: Tx) {
  return tx
    .select({
      id: urunler.id,
      ad: urunler.ad,
      stokKodu: urunler.stokKodu,
      barkod: urunler.barkod,
      satisFiyatiKurus: urunler.satisFiyatiKurus,
      kdvDahil: urunler.kdvDahil,
      kdvOrani: kdvOranlari.oran,
    })
    .from(urunler)
    .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
    .where(and(isNull(urunler.deletedAt), eq(urunler.aktif, true)))
    .orderBy(asc(urunler.ad))
    .limit(10_000);
}

/** POS için hızlı ürün arama (ad/stok kodu/barkod) */
export async function posUrunAra(tx: Tx, q: string) {
  const a = `%${q.trim()}%`;
  return tx
    .select({
      id: urunler.id,
      ad: urunler.ad,
      stokKodu: urunler.stokKodu,
      barkod: urunler.barkod,
      satisFiyatiKurus: urunler.satisFiyatiKurus,
      kdvDahil: urunler.kdvDahil,
      kdvOrani: kdvOranlari.oran,
    })
    .from(urunler)
    .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
    .where(and(isNull(urunler.deletedAt), eq(urunler.aktif, true), or(ilike(urunler.ad, a), ilike(urunler.stokKodu, a), eq(urunler.barkod, q.trim()))))
    .limit(20);
}

/** Ürünün KDV dahil POS fiyatı */
export function posFiyati(u: { satisFiyatiKurus: number; kdvDahil: boolean; kdvOrani: number }): number {
  return u.kdvDahil ? u.satisFiyatiKurus : bolYuvarla(u.satisFiyatiKurus * (100 + u.kdvOrani), 100);
}
