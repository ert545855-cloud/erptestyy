import "server-only";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { eticaretMagazalari, kdvOranlari, pazaryeriListeleri, urunler } from "@/db/schema";
import { KullaniciHatasi } from "@/lib/islem";
import { hataYaz, kimlikCoz, kimlikSakla, urunleriIceAktar, type Magaza, type Vt } from "./cekirdek";
import type { Kanal } from "./kanal";
import { kanalHaritasi } from "./kanallar";
import type { KategoriOzelligi, ListelemeGirdisi } from "./listeleme";

/** Ürün oluşturmayı destekleyen bağlı mağazalar */
export async function listelemeMagazalari(tx: Tx) {
  const r = await tx
    .select({ id: eticaretMagazalari.id, ad: eticaretMagazalari.ad, platform: eticaretMagazalari.platform, aktif: eticaretMagazalari.aktif })
    .from(eticaretMagazalari)
    .where(isNull(eticaretMagazalari.deletedAt))
    .orderBy(asc(eticaretMagazalari.ad));
  return r
    .filter((m) => m.aktif && kanalHaritasi.get(m.platform)?.listeleme)
    .map((m) => {
      const l = kanalHaritasi.get(m.platform)!.listeleme!;
      return { ...m, markaListesi: !!l.markaAra, ekAlanlar: l.ekAlanlar ?? [] };
    });
}

/** Mağaza ve kanalı (ürün oluşturma destekli) */
export async function magazaVeKanal(vt: Vt, magazaId: string): Promise<{ m: Magaza; kanal: Kanal & { listeleme: NonNullable<Kanal["listeleme"]> } }> {
  const [m] = await vt((tx) => tx.select().from(eticaretMagazalari).where(and(eq(eticaretMagazalari.id, magazaId), isNull(eticaretMagazalari.deletedAt))));
  const kanal = m ? kanalHaritasi.get(m.platform) : undefined;
  if (!m || !kanal?.listeleme) throw new KullaniciHatasi("Bu mağazada ürün oluşturma desteklenmiyor.");
  if (!m.aktif) throw new KullaniciHatasi("Mağaza bağlantısı kapalı.");
  return { m, kanal: kanal as Kanal & { listeleme: NonNullable<Kanal["listeleme"]> } };
}

/** Kategori özellikleri; değerleri ayrıca istenenler sınırlı eşzamanlılıkla tamamlanır */
export async function kategoriOzellikleri(vt: Vt, magazaId: string, kategoriId: string): Promise<KategoriOzelligi[]> {
  const { m, kanal } = await magazaVeKanal(vt, magazaId);
  const k = kimlikCoz(m);
  try {
    const liste = await kanal.listeleme.ozellikler(k, kategoriId);
    const eksik = liste.filter((o) => !o.degerler && !o.serbest);
    for (let i = 0; i < eksik.length; i += 5) {
      await Promise.all(
        eksik.slice(i, i + 5).map(async (o) => {
          o.degerler = (await kanal.listeleme.ozellikDegerleri(k, kategoriId, o.id)).slice(0, 3000);
        }),
      );
    }
    // Zorunlular önce, varyant özellikleri sonra
    return liste.sort((a, b) => Number(b.zorunlu) - Number(a.zorunlu) || Number(a.varyant) - Number(b.varyant));
  } finally {
    await kimlikSakla(vt, m).catch(() => undefined);
  }
}

export const listelemeSemasi = z.object({
  magazaId: z.string().uuid(),
  kategoriId: z.string().trim().min(1, "Kategori seçin"),
  kategoriAdi: z.string().trim().max(500).optional().default(""),
  markaId: z.string().trim().max(40).optional().default(""),
  markaAdi: z.string().trim().max(120).optional().default(""),
  baslik: z.string().trim().min(5, "Başlık en az 5 karakter").max(200, "Başlık çok uzun"),
  aciklama: z.string().trim().min(30, "Açıklama en az 30 karakter olmalı").max(30_000),
  ozellikler: z
    .array(z.object({ id: z.string().min(1), ad: z.string(), degerId: z.string().nullish(), deger: z.string().max(500).nullish() }))
    .max(200)
    .default([]),
  satisFiyati: z.coerce.number().min(0).optional(),
  listeFiyati: z.coerce.number().min(0).optional(),
  desi: z.coerce.number().min(0.1).max(500).default(1),
  hazirlikGun: z.coerce.number().int().min(0).max(30).default(2),
  ek: z.record(z.string(), z.string().max(200)).default({}),
});
export type ListelemeFormu = z.output<typeof listelemeSemasi>;

/**
 * Ürünü pazaryerine gönderir: ürün bilgisi (barkod, fiyat, stok, KDV, görsel) ERP'den, kategori/özellik/başlık
 * formdan gelir. Sonuç kuyruklu döner; durum 5 dakikada bir sorulur.
 */
export async function listelemeGonder(vt: Vt, firmaId: string, urunId: string, f: ListelemeFormu) {
  const { m, kanal } = await magazaVeKanal(vt, f.magazaId);
  const u = await vt(async (tx) => {
    const [x] = await tx
      .select({
        ad: urunler.ad,
        stokKodu: urunler.stokKodu,
        barkod: urunler.barkod,
        satis: urunler.satisFiyatiKurus,
        kdvDahil: urunler.kdvDahil,
        kdv: kdvOranlari.oran,
        gorsel: urunler.gorselUrl,
        stok: sql<string>`coalesce((select sum(h.miktar) from erp.stok_hareketleri h where h.urun_id = "urunler"."id"), 0)`,
      })
      .from(urunler)
      .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
      .where(and(eq(urunler.id, urunId), isNull(urunler.deletedAt)));
    return x;
  });
  if (!u) throw new KullaniciHatasi("Ürün bulunamadı.");
  if (!u.gorsel || !/^https:\/\//.test(u.gorsel)) throw new KullaniciHatasi("Pazaryeri en az bir görsel ister: ürün sayfasında https:// ile başlayan görsel adresi girin.");
  if (m.platform === "trendyol" && !f.markaId) throw new KullaniciHatasi("Trendyol için markayı listeden seçin.");
  if (m.platform === "hepsiburada" && !f.markaAdi) throw new KullaniciHatasi("Markayı yazın.");
  for (const a of kanal.listeleme.ekAlanlar ?? []) if (!f.ek[a.ad]?.trim()) throw new KullaniciHatasi(`${a.etiket} gerekli.`);

  // Zorunlu özellikler dolu mu?
  const k = kimlikCoz(m);
  const tanim = await kanal.listeleme.ozellikler(k, f.kategoriId);
  const bos = tanim.filter((o) => o.zorunlu && !f.ozellikler.some((s) => s.id === o.id && (s.degerId || s.deger?.trim())));
  if (bos.length) throw new KullaniciHatasi(`Zorunlu özellikler boş: ${bos.map((o) => o.ad).join(", ")}`);

  const kdvliKurus = u.kdvDahil ? u.satis : Math.round(u.satis * (1 + u.kdv / 100));
  const satis = f.satisFiyati ?? kdvliKurus / 100;
  if (satis <= 0) throw new KullaniciHatasi("Satış fiyatı sıfır olamaz.");
  const barkod = (u.barkod || u.stokKodu).trim();
  const girdi: ListelemeGirdisi = {
    barkod,
    stokKodu: u.stokKodu,
    anaKod: u.stokKodu,
    baslik: f.baslik,
    aciklama: f.aciklama,
    kategoriId: f.kategoriId,
    markaId: f.markaId || null,
    markaAdi: f.markaAdi || null,
    ozellikler: f.ozellikler.filter((o) => o.degerId || o.deger?.trim()),
    satisFiyatiTl: Math.round(satis * 100) / 100,
    listeFiyatiTl: Math.round(Math.max(f.listeFiyati ?? satis, satis) * 100) / 100,
    stok: Math.max(0, Math.floor(Number(u.stok))),
    kdvOrani: u.kdv,
    gorseller: [u.gorsel],
    desi: f.desi,
    hazirlikGun: f.hazirlikGun,
    ek: f.ek,
  };
  const kayit = {
    firmaId,
    magazaId: m.id,
    urunId,
    kategoriId: f.kategoriId,
    kategoriAdi: f.kategoriAdi || null,
    markaId: f.markaId || null,
    markaAdi: f.markaAdi || null,
    baslik: f.baslik,
    aciklama: f.aciklama,
    ozellikler: girdi.ozellikler,
    ek: { ...f.ek, barkod },
  };
  const yaz = (deger: Partial<typeof pazaryeriListeleri.$inferInsert>) =>
    vt((tx) =>
      tx
        .insert(pazaryeriListeleri)
        .values({ ...kayit, ...deger })
        .onConflictDoUpdate({ target: [pazaryeriListeleri.magazaId, pazaryeriListeleri.urunId], set: { ...kayit, ...deger } }),
    );
  try {
    const takipId = await kanal.listeleme.gonder(k, [girdi]);
    await yaz({ durum: "gonderildi", takipId, hata: null, gonderildiAt: new Date() });
    return takipId;
  } catch (e) {
    await yaz({ durum: "hata", hata: (e as Error).message.slice(0, 500) });
    throw e;
  } finally {
    await kimlikSakla(vt, m).catch(() => undefined);
  }
}

/** Gönderilmiş ürünlerin sonucunu sorar; yayına girenler için ürün eşleştirmesi yenilenir */
export async function listelemeDurumlariniYenile(vt: Vt, m: Magaza, kanal: Kanal) {
  if (!kanal.listeleme) return { yayinda: 0, hata: 0 };
  const bekleyen = await vt((tx) =>
    tx
      .select()
      .from(pazaryeriListeleri)
      .where(and(eq(pazaryeriListeleri.magazaId, m.id), eq(pazaryeriListeleri.durum, "gonderildi")))
      .orderBy(asc(pazaryeriListeleri.gonderildiAt))
      .limit(50),
  );
  if (bekleyen.length === 0) return { yayinda: 0, hata: 0 };
  const k = kimlikCoz(m);
  let yayinda = 0;
  let hata = 0;
  for (const takipId of [...new Set(bekleyen.map((b) => b.takipId).filter((x): x is string => !!x))]) {
    const sonuc = await kanal.listeleme.durum(k, takipId);
    for (const b of bekleyen.filter((x) => x.takipId === takipId)) {
      const s = sonuc.satirlar.find((x) => x.barkod === b.ek.barkod) ?? (sonuc.satirlar.length === 1 ? sonuc.satirlar[0] : undefined);
      if (!s || s.durum === "bekliyor") continue;
      await vt((tx) =>
        tx
          .update(pazaryeriListeleri)
          .set(s.durum === "basarili" ? { durum: "yayinda", hata: null } : { durum: "hata", hata: s.hata ?? "Pazaryeri ürünü reddetti." })
          .where(eq(pazaryeriListeleri.id, b.id)),
      );
      if (s.durum === "basarili") yayinda++;
      else hata++;
    }
  }
  await kimlikSakla(vt, m).catch(() => undefined);
  // Yeni ürünler stok/sipariş eşitlemesine girsin diye eşleştirme yenilenir
  if (yayinda > 0) await urunleriIceAktar(vt, m, kanal, false).catch((e: Error) => hataYaz(vt, m.id, `Ürün eşleştirme: ${e.message}`));
  return { yayinda, hata };
}

export async function urunListelemeleri(tx: Tx, urunId: string) {
  return tx
    .select({
      id: pazaryeriListeleri.id,
      magazaId: pazaryeriListeleri.magazaId,
      magaza: eticaretMagazalari.ad,
      platform: eticaretMagazalari.platform,
      kategoriId: pazaryeriListeleri.kategoriId,
      kategoriAdi: pazaryeriListeleri.kategoriAdi,
      markaId: pazaryeriListeleri.markaId,
      markaAdi: pazaryeriListeleri.markaAdi,
      baslik: pazaryeriListeleri.baslik,
      aciklama: pazaryeriListeleri.aciklama,
      ozellikler: pazaryeriListeleri.ozellikler,
      ek: pazaryeriListeleri.ek,
      durum: pazaryeriListeleri.durum,
      hata: pazaryeriListeleri.hata,
      gonderildiAt: pazaryeriListeleri.gonderildiAt,
    })
    .from(pazaryeriListeleri)
    .innerJoin(eticaretMagazalari, eq(eticaretMagazalari.id, pazaryeriListeleri.magazaId))
    .where(eq(pazaryeriListeleri.urunId, urunId))
    .orderBy(desc(pazaryeriListeleri.updatedAt));
}
