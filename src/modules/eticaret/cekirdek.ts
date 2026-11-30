import "server-only";
import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { cariler, eticaretMagazalari, eticaretSiparisleri, eticaretUrunEslesmeleri, kdvOranlari, stokHareketleri, urunler } from "@/db/schema";
import { coz, rastgeleToken, sifrele } from "@/lib/sifreleme";
import { KullaniciHatasi } from "@/lib/islem";
import { arkaPlanKiracisi } from "@/modules/kiraci/arka-plan";
import { stokHareketiEkle, tanimlar, urunKaydet, varsayilanDepo } from "@/modules/stok/servis";
import { stokHareketSemasi, urunSemasi } from "@/modules/stok/sema";
import { cariKaydet } from "@/modules/cari/servis";
import { cariSemasi } from "@/modules/cari/sema";
import { belgeKaydet, belgeOnayla, posFiyati } from "@/modules/satis/servis";
import { belgeSemasi } from "@/modules/satis/sema";
import { tahminiKesinti, type Kanal, type KanalAyarlari, type Kimlik, type OrtakSiparis, type StokDegisimi } from "./kanal";

/** Kiracı bağlamında kısa transaction açan çalıştırıcı (RLS altında) */
export type Vt = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
export type Magaza = typeof eticaretMagazalari.$inferSelect;

export const magazaAyarSemasi = z.object({
  ad: z.string().trim().min(2, "Mağaza adı girin").max(80),
  depoId: z.string().uuid().optional().or(z.literal("")).transform((v) => v || null),
  stokGonder: z.coerce.boolean().default(false),
  fiyatGonder: z.coerce.boolean().default(false),
  siparisAl: z.coerce.boolean().default(false),
  siparisBelgeTuru: z.enum(["siparis", "fatura"]).default("siparis"),
});

/* ------------------------------ Mağaza kaydı ------------------------------ */

/** Mağazanın çözülmüş kimlik bilgileri (eski WooCommerce kayıtlarıyla uyumlu) */
const kimlikOnbellek = new WeakMap<object, { k: Kimlik; once: string }>();

export function kimlikCoz(m: Pick<Magaza, "kimlikSifreli" | "anahtarSifreli" | "gizliSifreli" | "siteUrl">): Kimlik {
  const o = kimlikOnbellek.get(m);
  if (o) return o.k;
  let k: Kimlik;
  try {
    k = m.kimlikSifreli
      ? (JSON.parse(coz(m.kimlikSifreli)) as Kimlik)
      : { siteUrl: m.siteUrl, anahtar: m.anahtarSifreli ? coz(m.anahtarSifreli) : "", gizli: m.gizliSifreli ? coz(m.gizliSifreli) : "" };
  } catch {
    throw new KullaniciHatasi("Kayıtlı bağlantı bilgileri okunamadı (şifreleme anahtarı değişmiş olabilir). Bağlantı bilgilerini yeniden girip kaydedin.");
  }
  kimlikOnbellek.set(m, { k, once: JSON.stringify(k) });
  return k;
}

/**
 * Kanal işlemi sırasında kimlik değiştiyse (ör. OAuth belirteci yenilendi) şifreli olarak saklar.
 * kimlikCoz aynı mağaza nesnesi için aynı kimlik nesnesini verir; işlem sonunda bu çağrılır.
 */
export async function kimlikSakla(vt: Vt, m: Pick<Magaza, "id">) {
  const o = kimlikOnbellek.get(m);
  if (!o) return;
  const simdi = JSON.stringify(o.k);
  if (simdi === o.once) return;
  await vt((tx) => tx.update(eticaretMagazalari).set({ kimlikSifreli: sifrele(simdi) }).where(eq(eticaretMagazalari.id, m.id)));
  o.once = simdi;
}

export async function magazaGetir(tx: Tx, platform: string): Promise<Magaza | null> {
  const [m] = await tx
    .select()
    .from(eticaretMagazalari)
    .where(and(eq(eticaretMagazalari.platform, platform), isNull(eticaretMagazalari.deletedAt)))
    .orderBy(desc(eticaretMagazalari.createdAt))
    .limit(1);
  return m ?? null;
}

/**
 * Mağazayı kaydeder. Yeni kimlik alanı boş bırakılmışsa eski değer korunur.
 * Kimlik ve bağlantı testi çağıran tarafından önceden yapılmış olmalıdır.
 */
export async function magazaKaydet(
  tx: Tx,
  p: { firmaId: string; kullaniciId: string; platform: string; siteUrl: string; kimlik: Kimlik; ayarlar: KanalAyarlari; g: z.output<typeof magazaAyarSemasi> },
  mevcut: Magaza | null,
) {
  const ortak = {
    ad: p.g.ad,
    siteUrl: p.siteUrl,
    depoId: p.g.depoId,
    stokGonder: p.g.stokGonder,
    fiyatGonder: p.g.fiyatGonder,
    siparisAl: p.g.siparisAl,
    siparisBelgeTuru: p.g.siparisBelgeTuru,
    kullaniciId: p.kullaniciId,
    kimlikSifreli: sifrele(JSON.stringify(p.kimlik)),
    anahtarSifreli: null,
    gizliSifreli: null,
    ayarlar: { ...(mevcut?.ayarlar ?? {}), ...p.ayarlar },
    aktif: true,
    sonHata: null,
  };
  if (mevcut) {
    await tx.update(eticaretMagazalari).set(ortak).where(eq(eticaretMagazalari.id, mevcut.id));
    return mevcut.id;
  }
  const [m] = await tx
    .insert(eticaretMagazalari)
    .values({
      ...ortak,
      firmaId: p.firmaId,
      platform: p.platform,
      webhookGizliSifreli: sifrele(rastgeleToken(24)),
      // Siparişler bağlantı anından itibaren alınır; geçmiş siparişler "Geçmişi al" ile çekilir
      sonSiparisSenkron: new Date(),
    })
    .returning({ id: eticaretMagazalari.id });
  return m!.id;
}

export async function hataYaz(vt: Vt, magazaId: string, hata: string | null) {
  await vt((tx) =>
    tx.update(eticaretMagazalari).set({ sonHata: hata?.slice(0, 500) ?? null, sonHataAt: hata ? new Date() : null }).where(eq(eticaretMagazalari.id, magazaId)),
  );
}

/* ------------------------------ Ürün aktarma ------------------------------ */

export type AktarimSonucu = { eklenen: number; eslesen: number; toplam: number };

/**
 * Kanaldaki ürünleri ERP'ye alır: önce stok kodu, sonra barkodla mevcut ERP ürünü aranır; bulunamazsa
 * yeni ürün açılır. acilisStogu: yeni açılan ürünlere kanaldaki stok giriş hareketi olarak yazılır.
 */
export async function urunleriIceAktar(vt: Vt, m: Magaza, kanal: Kanal, acilisStogu: boolean, enFazla = 5000): Promise<AktarimSonucu> {
  const k = kimlikCoz(m);
  const sonuc: AktarimSonucu = { eklenen: 0, eslesen: 0, toplam: 0 };
  for await (const sayfa of kanal.urunSayfalari(k, m.ayarlar)) {
    if (sonuc.toplam >= enFazla) break;
    // Her sayfa ayrı transaction: büyük kataloglarda uzun kilitlenme olmasın
    await vt(async (tx) => {
      const kb = await arkaPlanKiracisi(tx, m.firmaId, m.kullaniciId);
      const t = await tanimlar(tx);
      const birim = t.birimler.find((x) => x.kisaltma.toUpperCase() === "ADET") ?? t.birimler[0];
      const kdvler = t.kdvOranlari;
      const kdvVarsayilan = kdvler.find((x) => x.varsayilan) ?? kdvler.at(-1);
      if (!birim || !kdvVarsayilan) throw new KullaniciHatasi("Önce en az bir birim ve KDV oranı tanımlayın.");
      const depoId = m.depoId ?? (await varsayilanDepo(tx));
      const mevcut = await tx
        .select({ uzakUrunId: eticaretUrunEslesmeleri.uzakUrunId, uzakVaryasyonId: eticaretUrunEslesmeleri.uzakVaryasyonId, urunId: eticaretUrunEslesmeleri.urunId })
        .from(eticaretUrunEslesmeleri)
        .where(eq(eticaretUrunEslesmeleri.magazaId, m.id));
      const esli = new Set(mevcut.map((x) => `${x.uzakUrunId}:${x.uzakVaryasyonId}`));
      const esliUrun = new Set(mevcut.map((x) => x.urunId));

      for (const a of sayfa) {
        sonuc.toplam++;
        if (esli.has(`${a.uzakUrunId}:${a.uzakVaryasyonId}`)) {
          sonuc.eslesen++;
          continue;
        }
        const stokKodu = (a.sku || `${m.platform.toUpperCase().slice(0, 4)}-${a.uzakVaryasyonId || a.uzakUrunId}`).slice(0, 50);
        const [bulunan] = await tx
          .select({ id: urunler.id })
          .from(urunler)
          .where(
            and(
              isNull(urunler.deletedAt),
              a.barkod
                ? sql`(lower(${urunler.stokKodu}) = lower(${stokKodu}) or ${urunler.barkod} = ${a.barkod})`
                : sql`lower(${urunler.stokKodu}) = lower(${stokKodu})`,
            ),
          )
          .limit(1);
        let urunId = bulunan?.id;
        if (urunId && esliUrun.has(urunId)) {
          // Aynı ERP ürünü bu kanalda başka bir kaleme zaten bağlı (yinelenen SKU): atla
          sonuc.eslesen++;
          continue;
        }
        if (!urunId) {
          const kdv = (a.kdvOrani != null && kdvler.find((x) => x.oran === a.kdvOrani)) || kdvVarsayilan;
          urunId = await urunKaydet(
            tx,
            kb,
            urunSemasi.parse({
              ad: a.ad.length >= 2 ? a.ad.slice(0, 200) : `Ürün ${a.uzakUrunId}`,
              stokKodu,
              barkod: a.barkod && /^[0-9A-Za-z\-.]{1,64}$/.test(a.barkod) ? a.barkod : "",
              birimId: birim.id,
              kdvOraniId: kdv.id,
              alisFiyati: 0,
              satisFiyati: a.fiyatKurus / 100,
              kdvDahil: true,
              kritikStok: 0,
              gorselUrl: a.gorsel && /^https:\/\//.test(a.gorsel) ? a.gorsel : "",
            }),
          );
          if (acilisStogu && a.stok && a.stok > 0) {
            await stokHareketiEkle(tx, kb, stokHareketSemasi.parse({ urunId, depoId, tip: "giris", miktar: String(a.stok), aciklama: `Açılış stoğu (${m.ad})` }));
          }
          sonuc.eklenen++;
        } else {
          sonuc.eslesen++;
          // ERP ürününde barkod yoksa kanaldakini yaz (paketlemede barkod okutmak için); başka üründe kullanılıyorsa dokunma
          if (a.barkod && /^[0-9A-Za-z\-.]{1,64}$/.test(a.barkod)) {
            await tx.execute(sql`
              update erp.urunler set barkod = ${a.barkod}, updated_at = now()
              where id = ${urunId} and barkod is null
                and not exists (select 1 from erp.urunler o where o.barkod = ${a.barkod} and o.deleted_at is null)`);
          }
        }
        esliUrun.add(urunId);
        await tx
          .insert(eticaretUrunEslesmeleri)
          .values({
            firmaId: m.firmaId,
            magazaId: m.id,
            urunId,
            uzakUrunId: a.uzakUrunId,
            uzakVaryasyonId: a.uzakVaryasyonId,
            uzakSku: a.sku || null,
            uzakEk: a.uzakEk ?? null,
          })
          .onConflictDoNothing();
      }
      await tx.update(eticaretMagazalari).set({ sonUrunAktarim: new Date() }).where(eq(eticaretMagazalari.id, m.id));
    });
  }
  return sonuc;
}

/* ------------------------------ Stok ve fiyat ------------------------------ */

/**
 * Eşleşmiş ürünlerin ERP stoğunu (ve istenirse KDV dahil fiyatını) kanala yazar. Yalnız değişenler gider.
 * urunIdleri verilmezse tüm eşleşmeler kontrol edilir.
 */
export async function stokGonder(vt: Vt, m: Magaza, kanal: Kanal, urunIdleri?: string[]): Promise<{ gonderilen: number }> {
  const fiyatAcik = m.fiyatGonder && kanal.fiyatGonderir;
  if (!m.stokGonder && !fiyatAcik) return { gonderilen: 0 };
  if (urunIdleri && urunIdleri.length === 0) return { gonderilen: 0 };
  const satirlar = await vt((tx) =>
    tx
      .select({
        eslesmeId: eticaretUrunEslesmeleri.id,
        uzakUrunId: eticaretUrunEslesmeleri.uzakUrunId,
        uzakVaryasyonId: eticaretUrunEslesmeleri.uzakVaryasyonId,
        uzakSku: eticaretUrunEslesmeleri.uzakSku,
        uzakEk: eticaretUrunEslesmeleri.uzakEk,
        sonStok: eticaretUrunEslesmeleri.sonGonderilenStok,
        sonFiyat: eticaretUrunEslesmeleri.sonGonderilenFiyatKurus,
        satisFiyatiKurus: urunler.satisFiyatiKurus,
        kdvDahil: urunler.kdvDahil,
        kdvOrani: kdvOranlari.oran,
        stok: m.depoId
          ? sql<string>`coalesce((select sum(h.miktar) from erp.stok_hareketleri h where h.urun_id = "urunler"."id" and h.depo_id = ${m.depoId}), 0)`
          : sql<string>`coalesce((select sum(h.miktar) from erp.stok_hareketleri h where h.urun_id = "urunler"."id"), 0)`,
      })
      .from(eticaretUrunEslesmeleri)
      .innerJoin(urunler, eq(urunler.id, eticaretUrunEslesmeleri.urunId))
      .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
      .where(and(eq(eticaretUrunEslesmeleri.magazaId, m.id), isNull(urunler.deletedAt), urunIdleri ? inArray(urunler.id, urunIdleri) : sql`true`)),
  );
  const degisimler: (StokDegisimi & { eslesmeId: string })[] = [];
  for (const s of satirlar) {
    const d: StokDegisimi & { eslesmeId: string } = { eslesmeId: s.eslesmeId, uzakUrunId: s.uzakUrunId, uzakVaryasyonId: s.uzakVaryasyonId, sku: s.uzakSku, uzakEk: s.uzakEk };
    const stok = Math.max(0, Math.floor(Number(s.stok)));
    if (m.stokGonder && (s.sonStok === null || Number(s.sonStok) !== stok)) d.stok = stok;
    const fiyat = posFiyati({ satisFiyatiKurus: s.satisFiyatiKurus, kdvDahil: s.kdvDahil, kdvOrani: s.kdvOrani });
    if (fiyatAcik && fiyat > 0 && s.sonFiyat !== fiyat) d.fiyatKurus = fiyat;
    if (d.stok !== undefined || d.fiyatKurus !== undefined) degisimler.push(d);
  }
  if (degisimler.length === 0) return { gonderilen: 0 };

  await kanal.stokFiyatGonder(kimlikCoz(m), m.ayarlar, degisimler);
  await vt(async (tx) => {
    for (const d of degisimler) {
      await tx
        .update(eticaretUrunEslesmeleri)
        .set({
          ...(d.stok !== undefined ? { sonGonderilenStok: String(d.stok) } : {}),
          ...(d.fiyatKurus !== undefined ? { sonGonderilenFiyatKurus: d.fiyatKurus } : {}),
          sonSenkron: new Date(),
        })
        .where(eq(eticaretUrunEslesmeleri.id, d.eslesmeId));
    }
    await tx.update(eticaretMagazalari).set({ sonStokSenkron: new Date() }).where(eq(eticaretMagazalari.id, m.id));
  });
  return { gonderilen: degisimler.length };
}

/** Son gönderimden beri stoğu ya da kartı (fiyat) değişen eşleşmiş ürünler */
export async function degisenUrunler(tx: Tx, m: Magaza): Promise<string[]> {
  const sinir = m.sonStokSenkron ? sql`${m.sonStokSenkron.toISOString()}::timestamptz - interval '1 minute'` : null;
  const stoklu = await tx
    .selectDistinct({ urunId: stokHareketleri.urunId })
    .from(stokHareketleri)
    .innerJoin(eticaretUrunEslesmeleri, and(eq(eticaretUrunEslesmeleri.urunId, stokHareketleri.urunId), eq(eticaretUrunEslesmeleri.magazaId, m.id)))
    .where(sinir ? gt(stokHareketleri.createdAt, sinir) : sql`true`);
  const kartli = m.fiyatGonder
    ? await tx
        .select({ urunId: urunler.id })
        .from(urunler)
        .innerJoin(eticaretUrunEslesmeleri, and(eq(eticaretUrunEslesmeleri.urunId, urunler.id), eq(eticaretUrunEslesmeleri.magazaId, m.id)))
        .where(sinir ? gt(urunler.updatedAt, sinir) : sql`true`)
    : [];
  return [...new Set([...stoklu, ...kartli].map((s) => s.urunId))];
}

/* ------------------------------ Sipariş → ERP ------------------------------ */

function oranYakinlastir(oran: number, oranlar: number[]): number {
  return oranlar.reduce((en, o) => (Math.abs(o - oran) < Math.abs(en - oran) ? o : en), oranlar[0] ?? 20);
}

/**
 * Tek bir kanal siparişini ERP'ye satış belgesi olarak yazar (aynı sipariş ikinci kez yazılmaz).
 * Müşteri e-postasıyla (yoksa vergi numarasıyla) cari bulunur, yoksa açılır. Ürünü eşleşmeyen satır varsa
 * belge taslak bırakılır. Döndürür: oluşturulan belge kimliği ya da null (alınmadı / zaten vardı).
 */
/** Kargo etiketi için teslimat adresi (kanal ayrıca vermediyse müşteri adresi) */
export function teslimatBilgisi(s: OrtakSiparis) {
  const t = s.teslimat;
  const ad = (t?.ad || s.musteri.ad || "").slice(0, 200);
  const adres = (t?.adres || s.musteri.adres || "").slice(0, 500);
  if (!ad && !adres) return null;
  return {
    ad,
    telefon: (t?.telefon || s.musteri.telefon || null)?.slice(0, 40) ?? null,
    eposta: s.musteri.eposta?.slice(0, 200) ?? null,
    adres,
    il: (t ? t.il : s.musteri.il)?.slice(0, 100) ?? null,
    ilce: (t ? t.ilce : s.musteri.ilce)?.slice(0, 100) ?? null,
    postaKodu: t?.postaKodu?.slice(0, 20) ?? null,
  };
}

export async function siparisIsle(tx: Tx, m: Magaza, s: OrtakSiparis): Promise<string | null> {
  if (!s.alinir) {
    await tx.update(eticaretSiparisleri).set({ uzakDurum: s.durum }).where(and(eq(eticaretSiparisleri.magazaId, m.id), eq(eticaretSiparisleri.uzakId, s.uzakId)));
    return null;
  }
  const [kayit] = await tx
    .insert(eticaretSiparisleri)
    .values({
      firmaId: m.firmaId,
      magazaId: m.id,
      uzakId: s.uzakId,
      uzakNo: s.no,
      uzakDurum: s.durum,
      musteri: s.musteri.ad || s.musteri.eposta || null,
      toplamKurus: Math.round(s.toplamTl * 100),
      tarih: s.tarih,
      teslimat: teslimatBilgisi(s),
      ...tahminiKesinti(m.ayarlar, Math.round(s.toplamTl * 100), s.tarih),
    })
    .onConflictDoNothing()
    .returning({ id: eticaretSiparisleri.id });
  if (!kayit) {
    await tx.update(eticaretSiparisleri).set({ uzakDurum: s.durum }).where(and(eq(eticaretSiparisleri.magazaId, m.id), eq(eticaretSiparisleri.uzakId, s.uzakId)));
    return null;
  }
  const k = await arkaPlanKiracisi(tx, m.firmaId, m.kullaniciId);
  const kanalAdi = m.ad;

  // Cari
  const eposta = s.musteri.eposta?.trim().toLowerCase() || null;
  const epostaGecerli = !!eposta && z.string().email().safeParse(eposta).success;
  const vergiNo = s.musteri.vergiNo?.replace(/\D/g, "") || null;
  let cariId: string | undefined;
  if (epostaGecerli) {
    const [c] = await tx.select({ id: cariler.id }).from(cariler).where(and(isNull(cariler.deletedAt), sql`lower(${cariler.eposta}) = ${eposta}`)).limit(1);
    cariId = c?.id;
  }
  if (!cariId && vergiNo && (vergiNo.length === 10 || vergiNo.length === 11)) {
    const [c] = await tx.select({ id: cariler.id }).from(cariler).where(and(isNull(cariler.deletedAt), eq(cariler.vergiNo, vergiNo))).limit(1);
    cariId = c?.id;
  }
  if (!cariId) {
    const unvan = (s.musteri.firma || s.musteri.ad || eposta || `${kanalAdi} müşterisi #${s.no}`).slice(0, 250);
    const temel = {
      tip: "musteri",
      unvan: unvan.length >= 2 ? unvan : `${kanalAdi} müşterisi #${s.no}`,
      eposta: epostaGecerli ? eposta : "",
      telefon: s.musteri.telefon?.slice(0, 30) ?? "",
      adres: s.musteri.adres?.slice(0, 1000) ?? "",
      il: s.musteri.il?.slice(0, 50) ?? "",
      ilce: s.musteri.ilce?.slice(0, 50) ?? "",
      vergiDairesi: s.musteri.vergiDairesi?.slice(0, 100) ?? "",
      notlar: `${kanalAdi} siparişinden otomatik açıldı`,
    };
    // Vergi no geçersiz çıkarsa (kontrol hanesi) onsuz aç
    const ilk = cariSemasi.safeParse({ ...temel, vergiNo: vergiNo ?? "" });
    cariId = await cariKaydet(tx, k, ilk.success ? ilk.data : cariSemasi.parse({ ...temel, vergiNo: "" }));
  }

  // Satırlar
  const eslesmeler = await tx
    .select({
      urunId: eticaretUrunEslesmeleri.urunId,
      uzakUrunId: eticaretUrunEslesmeleri.uzakUrunId,
      uzakVaryasyonId: eticaretUrunEslesmeleri.uzakVaryasyonId,
      uzakSku: eticaretUrunEslesmeleri.uzakSku,
      oran: kdvOranlari.oran,
    })
    .from(eticaretUrunEslesmeleri)
    .innerJoin(urunler, eq(urunler.id, eticaretUrunEslesmeleri.urunId))
    .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
    .where(eq(eticaretUrunEslesmeleri.magazaId, m.id));
  const harita = new Map(eslesmeler.map((e) => [`${e.uzakUrunId}:${e.uzakVaryasyonId}`, e]));
  const skuHarita = new Map(eslesmeler.filter((e) => e.uzakSku).map((e) => [e.uzakSku!.toLowerCase(), e]));
  // Varyasyon kimliği kanal genelinde tekil (Trendyol barkodu, Shopify varyant kimliği): ürün kimliği gelmese de eşleşir
  const varHarita = new Map(eslesmeler.filter((e) => e.uzakVaryasyonId).map((e) => [e.uzakVaryasyonId, e]));
  const oranlar = await tx.select({ oran: kdvOranlari.oran, varsayilan: kdvOranlari.varsayilan }).from(kdvOranlari).where(eq(kdvOranlari.aktif, true));
  const varsayilanOran = oranlar.find((o) => o.varsayilan)?.oran ?? 20;
  const oranListesi = [0, ...oranlar.map((o) => o.oran)];

  const satirYap = (aciklama: string, miktar: number, toplamTl: number, vergiTl: number | undefined, kdv: number | null | undefined, urunId: string | null, urunOrani?: number) => {
    const oran = s.vergiDahil
      ? oranYakinlastir(kdv ?? urunOrani ?? varsayilanOran, oranListesi)
      : toplamTl > 0 && vergiTl !== undefined
        ? oranYakinlastir((vergiTl / toplamTl) * 100, oranListesi)
        : oranYakinlastir(kdv ?? urunOrani ?? varsayilanOran, oranListesi);
    return {
      urunId,
      aciklama: aciklama.slice(0, 500) || "Ürün",
      miktar: String(miktar),
      birim: "ADET",
      birimFiyat: Math.max(0, Math.round((toplamTl / miktar) * 100) / 100),
      iskontoYuzde: 0,
      kdvOrani: oran,
    };
  };
  let eslesmeyen = 0;
  const satirlar = s.satirlar
    .filter((l) => l.miktar > 0)
    .map((l) => {
      const e =
        harita.get(`${l.uzakUrunId}:${l.uzakVaryasyonId}`) ??
        harita.get(`${l.uzakUrunId}:`) ??
        (l.uzakVaryasyonId ? varHarita.get(l.uzakVaryasyonId) : undefined) ??
        (l.barkod ? varHarita.get(l.barkod) : undefined) ??
        (l.sku ? skuHarita.get(l.sku.toLowerCase()) : undefined) ??
        (l.barkod ? skuHarita.get(l.barkod.toLowerCase()) : undefined);
      if (!e) eslesmeyen++;
      return satirYap(`${l.ad}${l.sku ? ` (${l.sku})` : ""}`, l.miktar, l.toplamTl, l.vergiTl, l.kdvOrani, e?.urunId ?? null, e?.oran);
    });
  for (const x of s.ekSatirlar) if (x.toplamTl > 0) satirlar.push(satirYap(x.ad, 1, x.toplamTl, x.vergiTl, x.kdvOrani, null));
  if (satirlar.length === 0) throw new KullaniciHatasi("Siparişte satır yok");

  const tarih = new Date(s.tarih.getTime() + 3 * 3600_000).toISOString().slice(0, 10);
  const belgeId = await belgeKaydet(
    tx,
    k,
    belgeSemasi.parse({
      tur: m.siparisBelgeTuru === "fatura" ? "fatura" : "siparis",
      yon: "satis",
      cariId,
      depoId: m.depoId ?? "",
      tarih,
      kdvDahilFiyat: s.vergiDahil,
      notlar: [`${kanalAdi} siparişi #${s.no}`, s.not].filter(Boolean).join(" · ").slice(0, 2000),
      satirlar,
    }),
  );
  if (eslesmeyen === 0) await belgeOnayla(tx, k, belgeId);
  await tx
    .update(eticaretSiparisleri)
    .set({
      belgeId,
      cariId,
      durum: eslesmeyen ? "eslesmeyen_urun" : "aktarildi",
      not: eslesmeyen ? `${eslesmeyen} satırdaki ürün ERP'de eşleşmedi; belge taslak bırakıldı.` : null,
    })
    .where(eq(eticaretSiparisleri.id, kayit.id));
  return belgeId;
}

/**
 * Son senkrondan beri değişen siparişleri çeker ve işler. Her sipariş ayrı transaction: biri hata verirse
 * hata kaydedilir, diğerleri devam eder.
 */
export async function siparisleriAl(vt: Vt, m: Magaza, kanal: Kanal, { gecmisGun }: { gecmisGun?: number } = {}): Promise<{ alinan: number; hatali: number }> {
  const baslangic0 = gecmisGun ? new Date(Date.now() - gecmisGun * 86_400_000) : (m.sonSiparisSenkron ?? new Date(Date.now() - 86_400_000));
  // Saat farkı ve gecikmelere karşı 10 dakika geriden başla (tekrar gelen siparişler yazılmaz)
  const baslangic = new Date(baslangic0.getTime() - 10 * 60_000);
  let alinan = 0;
  let hatali = 0;
  let enSon = m.sonSiparisSenkron ?? baslangic0;
  for await (const sayfa of kanal.siparisSayfalari(kimlikCoz(m), m.ayarlar, baslangic)) {
    for (const s of sayfa) {
      if (s.guncelleme > enSon) enSon = s.guncelleme;
      try {
        const id = await vt((tx) => siparisIsle(tx, m, s));
        if (id) alinan++;
      } catch (e) {
        hatali++;
        const mesaj = e instanceof Error ? e.message : "Bilinmeyen hata";
        await vt((tx) =>
          tx
            .insert(eticaretSiparisleri)
            .values({ firmaId: m.firmaId, magazaId: m.id, uzakId: s.uzakId, uzakNo: s.no, uzakDurum: s.durum, toplamKurus: Math.round(s.toplamTl * 100), tarih: s.tarih, durum: "hata", not: mesaj.slice(0, 500) })
            .onConflictDoNothing(),
        ).catch(() => undefined);
      }
    }
  }
  await vt((tx) => tx.update(eticaretMagazalari).set({ sonSiparisSenkron: enSon > new Date() ? new Date() : enSon }).where(eq(eticaretMagazalari.id, m.id)));
  return { alinan, hatali };
}

export async function hataliSiparisiSifirla(tx: Tx, id: string) {
  await tx.delete(eticaretSiparisleri).where(and(eq(eticaretSiparisleri.id, id), eq(eticaretSiparisleri.durum, "hata")));
}

export async function sonSiparisler(tx: Tx, magazaId: string) {
  return tx.select().from(eticaretSiparisleri).where(eq(eticaretSiparisleri.magazaId, magazaId)).orderBy(desc(eticaretSiparisleri.createdAt)).limit(30);
}

export async function eslesmeSayisi(tx: Tx, magazaId: string) {
  const [r] = await tx.select({ n: sql<number>`count(*)::int` }).from(eticaretUrunEslesmeleri).where(eq(eticaretUrunEslesmeleri.magazaId, magazaId));
  return r?.n ?? 0;
}

/* ------------------------------ Hakediş mutabakatı ------------------------------ */

/**
 * Kanalın gerçek hakediş kayıtlarını (komisyon, satıcı hakedişi, ödeme tarihi) siparişlere işler.
 * Tahmini kesintilerin yerini alır. Kanal desteklemiyorsa hiçbir şey yapmaz.
 */
export async function hakedisleriAl(vt: Vt, m: Magaza, kanal: Kanal, gun = 45): Promise<{ guncellenen: number }> {
  if (!kanal.hakedisler) return { guncellenen: 0 };
  const bitis = new Date();
  const baslangic = new Date(bitis.getTime() - gun * 86_400_000);
  // Aynı siparişin satır satır gelen kayıtları toplanır
  const toplam = new Map<string, { komisyon: number; diger: number; hakedis: number; odeme: Date | null; uzakId?: string | null }>();
  for await (const sayfa of kanal.hakedisler(kimlikCoz(m), m.ayarlar, baslangic, bitis)) {
    for (const h of sayfa) {
      const t = toplam.get(h.siparisNo) ?? { komisyon: 0, diger: 0, hakedis: 0, odeme: null, uzakId: h.uzakId };
      t.komisyon += h.komisyonTl;
      t.diger += h.digerKesintiTl ?? 0;
      t.hakedis += h.saticiHakedisiTl;
      if (h.odemeTarihi && (!t.odeme || h.odemeTarihi > t.odeme)) t.odeme = h.odemeTarihi;
      toplam.set(h.siparisNo, t);
    }
  }
  let guncellenen = 0;
  await vt(async (tx) => {
    for (const [no, t] of toplam) {
      const r = await tx
        .update(eticaretSiparisleri)
        .set({
          komisyonKurus: Math.round(t.komisyon * 100),
          hizmetKurus: Math.round(t.diger * 100),
          kargoKurus: 0,
          hakedisKurus: Math.round(t.hakedis * 100),
          hakedisTarihi: t.odeme ? new Date(t.odeme.getTime() + 3 * 3600_000).toISOString().slice(0, 10) : undefined,
          kesintiKaynagi: "gercek",
        })
        .where(and(eq(eticaretSiparisleri.magazaId, m.id), t.uzakId ? eq(eticaretSiparisleri.uzakId, t.uzakId) : eq(eticaretSiparisleri.uzakNo, no)))
        .returning({ id: eticaretSiparisleri.id });
      guncellenen += r.length;
    }
  });
  return { guncellenen };
}

/** Kesinti ayarı değişince henüz gerçek kaydı gelmemiş siparişlerin tahminini yeniler */
export async function tahminleriYenile(tx: Tx, m: Magaza) {
  const liste = await tx
    .select({ id: eticaretSiparisleri.id, toplam: eticaretSiparisleri.toplamKurus, tarih: eticaretSiparisleri.tarih, createdAt: eticaretSiparisleri.createdAt })
    .from(eticaretSiparisleri)
    .where(and(eq(eticaretSiparisleri.magazaId, m.id), eq(eticaretSiparisleri.kesintiKaynagi, "tahmini")));
  for (const s of liste) {
    await tx.update(eticaretSiparisleri).set(tahminiKesinti(m.ayarlar, s.toplam, s.tarih ?? s.createdAt)).where(eq(eticaretSiparisleri.id, s.id));
  }
  return liste.length;
}

/* ------------------------------ SwipeUp: ERP'den yayınlama ------------------------------ */

/**
 * ERP ürünlerini SwipeUp Store'da yayınlar: fotoğrafı ve satış fiyatı olan aktif ürünler sku (stok kodu) ile
 * oluşturulur/güncellenir ve eşleşmeye yazılır. Bir çalıştırmada en fazla `enFazla` ürün (sonraki çalıştırma kaldığı yerden).
 */
export async function swipeupYayinlaToplu(vt: Vt, m: Magaza, enFazla = 60): Promise<{ yayinlanan: number; hatali: number; kalan: number; sonHata: string | null }> {
  const { swipeupYayinla } = await import("./kanallar/swipeup");
  const adaylar = await vt((tx) =>
    tx
      .select({
        id: urunler.id,
        ad: urunler.ad,
        stokKodu: urunler.stokKodu,
        aciklama: urunler.aciklama,
        gorselUrl: urunler.gorselUrl,
        satisFiyatiKurus: urunler.satisFiyatiKurus,
        kdvDahil: urunler.kdvDahil,
        kdvOrani: kdvOranlari.oran,
        eslesmeId: eticaretUrunEslesmeleri.id,
        stok: m.depoId
          ? sql<string>`coalesce((select sum(h.miktar) from erp.stok_hareketleri h where h.urun_id = "urunler"."id" and h.depo_id = ${m.depoId}), 0)`
          : sql<string>`coalesce((select sum(h.miktar) from erp.stok_hareketleri h where h.urun_id = "urunler"."id"), 0)`,
      })
      .from(urunler)
      .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
      .leftJoin(eticaretUrunEslesmeleri, and(eq(eticaretUrunEslesmeleri.urunId, urunler.id), eq(eticaretUrunEslesmeleri.magazaId, m.id)))
      .where(and(isNull(urunler.deletedAt), eq(urunler.aktif, true), sql`${urunler.satisFiyatiKurus} > 0`, sql`${urunler.gorselUrl} like 'https://%'`))
      // Önce hiç yayınlanmamış olanlar
      .orderBy(sql`${eticaretUrunEslesmeleri.id} is not null`, urunler.ad),
  );
  const kimlik = kimlikCoz(m);
  const yeni = adaylar.filter((a) => !a.eslesmeId);
  const is = yeni.slice(0, enFazla);
  let yayinlanan = 0;
  let hatali = 0;
  let sonHata: string | null = null;
  for (const a of is) {
    const fiyat = posFiyati({ satisFiyatiKurus: a.satisFiyatiKurus, kdvDahil: a.kdvDahil, kdvOrani: a.kdvOrani });
    const stok = Math.max(0, Math.floor(Number(a.stok)));
    try {
      const uzakId = await swipeupYayinla(kimlik, { stokKodu: a.stokKodu, ad: a.ad, aciklama: a.aciklama, fiyatKurus: fiyat, stok, gorselUrl: a.gorselUrl }, true);
      await vt((tx) =>
        tx
          .insert(eticaretUrunEslesmeleri)
          .values({ firmaId: m.firmaId, magazaId: m.id, urunId: a.id, uzakUrunId: uzakId, uzakVaryasyonId: "", uzakSku: a.stokKodu, sonGonderilenStok: String(stok), sonGonderilenFiyatKurus: fiyat, sonSenkron: new Date() })
          .onConflictDoNothing(),
      );
      yayinlanan++;
    } catch (e) {
      hatali++;
      sonHata = (e as Error).message;
    }
  }
  return { yayinlanan, hatali, kalan: Math.max(0, yeni.length - is.length), sonHata };
}
