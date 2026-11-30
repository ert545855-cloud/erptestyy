import "server-only";
import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import {
  cariler,
  eticaretMagazalari,
  eticaretSiparisleri,
  eticaretUrunEslesmeleri,
  kdvOranlari,
  stokHareketleri,
  urunler,
} from "@/db/schema";
import { coz, rastgeleToken, sifrele } from "@/lib/sifreleme";
import { KullaniciHatasi } from "@/lib/islem";
import { arkaPlanKiracisi } from "@/modules/kiraci/arka-plan";
import { tanimlar, urunKaydet, stokHareketiEkle, varsayilanDepo } from "@/modules/stok/servis";
import { urunSemasi, stokHareketSemasi } from "@/modules/stok/sema";
import { cariKaydet } from "@/modules/cari/servis";
import { cariSemasi } from "@/modules/cari/sema";
import { belgeKaydet, belgeOnayla, posFiyati } from "@/modules/satis/servis";
import { belgeSemasi } from "@/modules/satis/sema";
import { woo, type WooBaglanti, type WooSiparis, type WooUrun, type WooVaryasyon } from "./istemci";

/** Kiracı bağlamında kısa transaction açan çalıştırıcı (RLS altında) */
export type Vt = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
export type Magaza = typeof eticaretMagazalari.$inferSelect;

export const magazaSemasi = z.object({
  ad: z.string().trim().min(2, "Mağaza adı girin").max(80),
  siteUrl: z.string().trim().min(8, "Mağaza adresini girin").max(300),
  anahtar: z.string().trim().max(100).optional(),
  gizli: z.string().trim().max(100).optional(),
  depoId: z.string().uuid().optional().or(z.literal("")).transform((v) => v || null),
  stokGonder: z.coerce.boolean().default(false),
  fiyatGonder: z.coerce.boolean().default(false),
  siparisAl: z.coerce.boolean().default(false),
  siparisBelgeTuru: z.enum(["siparis", "fatura"]).default("siparis"),
});

/** Siparişte bu Woo durumları ERP'ye alınır; diğerleri (bekleyen ödeme, iptal, başarısız) atlanır */
const ALINAN_DURUMLAR = new Set(["processing", "completed", "on-hold"]);

export function baglanti(m: Pick<Magaza, "siteUrl" | "anahtarSifreli" | "gizliSifreli">): WooBaglanti {
  return { siteUrl: m.siteUrl, anahtar: coz(m.anahtarSifreli), gizli: coz(m.gizliSifreli) };
}

export async function magazaGetir(tx: Tx): Promise<Magaza | null> {
  const [m] = await tx.select().from(eticaretMagazalari).where(isNull(eticaretMagazalari.deletedAt)).orderBy(desc(eticaretMagazalari.createdAt)).limit(1);
  return m ?? null;
}

/** Bağlantıyı dener; mağaza adı ve ürün sayısını döndürür */
export async function baglantiTesti(b: WooBaglanti) {
  const { veri, toplamSayfa } = await woo<WooUrun[]>(b, "GET", "products", { sorgu: { per_page: 1, status: "any" } });
  const para = await woo<{ value?: string }>(b, "GET", "settings/general/woocommerce_currency").then((r) => r.veri.value ?? null).catch(() => null);
  return { urunSayisi: Array.isArray(veri) ? toplamSayfa : 0, paraBirimi: para };
}

export async function magazaKaydet(tx: Tx, firmaId: string, kullaniciId: string, g: z.output<typeof magazaSemasi>, mevcut: Magaza | null) {
  const ortak = {
    ad: g.ad,
    siteUrl: g.siteUrl.replace(/\/+$/, ""),
    depoId: g.depoId,
    stokGonder: g.stokGonder,
    fiyatGonder: g.fiyatGonder,
    siparisAl: g.siparisAl,
    siparisBelgeTuru: g.siparisBelgeTuru,
    kullaniciId,
    aktif: true,
    sonHata: null,
  };
  if (mevcut) {
    await tx
      .update(eticaretMagazalari)
      .set({ ...ortak, ...(g.anahtar && g.gizli ? { anahtarSifreli: sifrele(g.anahtar), gizliSifreli: sifrele(g.gizli) } : {}) })
      .where(eq(eticaretMagazalari.id, mevcut.id));
    return mevcut.id;
  }
  if (!g.anahtar || !g.gizli) throw new KullaniciHatasi("Tüketici anahtarı ve gizli anahtar zorunludur.");
  const [m] = await tx
    .insert(eticaretMagazalari)
    .values({
      ...ortak,
      firmaId,
      anahtarSifreli: sifrele(g.anahtar),
      gizliSifreli: sifrele(g.gizli),
      webhookGizliSifreli: sifrele(rastgeleToken(24)),
      // Siparişler bağlantı anından itibaren alınır; geçmiş siparişler "Geçmişi al" ile çekilebilir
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

/* --------------------------------------------------------------------------
 *  Ürün içe aktarma (mağaza → ERP)
 * ------------------------------------------------------------------------ */

const tlKurus = (s: string | number | null | undefined) => Math.max(0, Math.round(Number(s || 0) * 100));
const htmlsiz = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#8211;/g, "–").trim();

type AktarimSonucu = { eklenen: number; eslesen: number; atlanan: number; toplam: number };

/**
 * Mağazadaki ürünleri ERP'ye alır. Stok kodu (SKU) aynı olan ERP ürünüyle eşleştirir, yoksa yeni ürün açar.
 * Varyasyonlu ürünlerde her varyasyon ayrı ERP ürünü olur. acilisStogu: yeni açılan ürünlere mağazadaki stok girilir.
 */
export async function urunleriIceAktar(vt: Vt, m: Magaza, acilisStogu: boolean, enFazla = 2000): Promise<AktarimSonucu> {
  const b = baglanti(m);
  const sonuc: AktarimSonucu = { eklenen: 0, eslesen: 0, atlanan: 0, toplam: 0 };
  type Aday = { uzakUrunId: string; uzakVaryasyonId: string; sku: string; ad: string; fiyat: number; stok: number | null; gorsel: string | null };

  for (let sayfa = 1; sayfa <= 50 && sonuc.toplam < enFazla; sayfa++) {
    const { veri: liste, toplamSayfa } = await woo<WooUrun[]>(b, "GET", "products", { sorgu: { per_page: 100, page: sayfa, status: "publish", orderby: "id", order: "asc" } });
    const adaylar: Aday[] = [];
    for (const p of liste) {
      if (p.type === "variable") {
        const { veri: vars } = await woo<WooVaryasyon[]>(b, "GET", `products/${p.id}/variations`, { sorgu: { per_page: 100 } });
        for (const v of vars) {
          adaylar.push({
            uzakUrunId: String(p.id),
            uzakVaryasyonId: String(v.id),
            sku: v.sku || "",
            ad: `${htmlsiz(p.name)} - ${v.attributes.map((a) => a.option).join(" / ")}`.slice(0, 200),
            fiyat: tlKurus(v.price || v.regular_price),
            stok: v.manage_stock === true ? v.stock_quantity : null,
            gorsel: v.image?.src ?? p.images?.[0]?.src ?? null,
          });
        }
      } else if (p.type === "simple") {
        adaylar.push({
          uzakUrunId: String(p.id),
          uzakVaryasyonId: "",
          sku: p.sku || "",
          ad: htmlsiz(p.name).slice(0, 200),
          fiyat: tlKurus(p.price || p.regular_price),
          stok: p.manage_stock ? p.stock_quantity : null,
          gorsel: p.images?.[0]?.src ?? null,
        });
      } else sonuc.atlanan++; // gruplu / harici ürünlerin stoğu yok
    }

    // Her sayfa ayrı transaction: büyük kataloglarda uzun kilitlenme olmasın
    await vt(async (tx) => {
      const k = await arkaPlanKiracisi(tx, m.firmaId, m.kullaniciId);
      const t = await tanimlar(tx);
      const birim = t.birimler.find((x) => x.kisaltma.toUpperCase() === "ADET") ?? t.birimler[0];
      const kdv = t.kdvOranlari.find((x) => x.varsayilan) ?? t.kdvOranlari.at(-1);
      if (!birim || !kdv) throw new KullaniciHatasi("Önce en az bir birim ve KDV oranı tanımlayın.");
      const depoId = m.depoId ?? (await varsayilanDepo(tx));
      const mevcutEslesmeler = await tx
        .select({ uzakUrunId: eticaretUrunEslesmeleri.uzakUrunId, uzakVaryasyonId: eticaretUrunEslesmeleri.uzakVaryasyonId })
        .from(eticaretUrunEslesmeleri)
        .where(eq(eticaretUrunEslesmeleri.magazaId, m.id));
      const esli = new Set(mevcutEslesmeler.map((x) => `${x.uzakUrunId}:${x.uzakVaryasyonId}`));

      for (const a of adaylar) {
        sonuc.toplam++;
        if (esli.has(`${a.uzakUrunId}:${a.uzakVaryasyonId}`)) {
          sonuc.eslesen++;
          continue;
        }
        const stokKodu = (a.sku || `WOO-${a.uzakUrunId}${a.uzakVaryasyonId ? `-${a.uzakVaryasyonId}` : ""}`).slice(0, 50);
        const [var_] = await tx
          .select({ id: urunler.id })
          .from(urunler)
          .where(and(isNull(urunler.deletedAt), sql`lower(${urunler.stokKodu}) = lower(${stokKodu})`))
          .limit(1);
        let urunId = var_?.id;
        if (!urunId) {
          urunId = await urunKaydet(
            tx,
            k,
            urunSemasi.parse({
              ad: a.ad.length >= 2 ? a.ad : `Ürün ${a.uzakUrunId}`,
              stokKodu,
              birimId: birim.id,
              kdvOraniId: kdv.id,
              alisFiyati: 0,
              satisFiyati: a.fiyat / 100,
              kdvDahil: true,
              kritikStok: 0,
              gorselUrl: a.gorsel && /^https:\/\//.test(a.gorsel) ? a.gorsel : "",
            }),
          );
          if (acilisStogu && a.stok && a.stok > 0) {
            await stokHareketiEkle(tx, k, stokHareketSemasi.parse({ urunId, depoId, tip: "giris", miktar: String(a.stok), aciklama: `Açılış stoğu (${m.ad})` }));
          }
          sonuc.eklenen++;
        } else sonuc.eslesen++;
        await tx
          .insert(eticaretUrunEslesmeleri)
          .values({ firmaId: m.firmaId, magazaId: m.id, urunId, uzakUrunId: a.uzakUrunId, uzakVaryasyonId: a.uzakVaryasyonId, uzakSku: a.sku || null })
          .onConflictDoNothing();
      }
      await tx.update(eticaretMagazalari).set({ sonUrunAktarim: new Date() }).where(eq(eticaretMagazalari.id, m.id));
    });
    if (sayfa >= toplamSayfa) break;
  }
  return sonuc;
}

/* --------------------------------------------------------------------------
 *  Stok ve fiyat gönderimi (ERP → mağaza)
 * ------------------------------------------------------------------------ */

/**
 * Eşleşmiş ürünlerin ERP stoğunu (ve istenirse KDV dahil satış fiyatını) mağazaya yazar.
 * Yalnız değişenler gönderilir. urunIdleri verilmezse tüm eşleşmeler kontrol edilir.
 */
export async function stokGonder(vt: Vt, m: Magaza, urunIdleri?: string[]): Promise<{ gonderilen: number }> {
  if (!m.stokGonder && !m.fiyatGonder) return { gonderilen: 0 };
  const satirlar = await vt((tx) =>
    tx
      .select({
        eslesmeId: eticaretUrunEslesmeleri.id,
        uzakUrunId: eticaretUrunEslesmeleri.uzakUrunId,
        uzakVaryasyonId: eticaretUrunEslesmeleri.uzakVaryasyonId,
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
  type Degisim = { eslesmeId: string; uzakUrunId: string; uzakVaryasyonId: string; stok?: number; fiyat?: number };
  const degisimler: Degisim[] = [];
  for (const s of satirlar) {
    const d: Degisim = { eslesmeId: s.eslesmeId, uzakUrunId: s.uzakUrunId, uzakVaryasyonId: s.uzakVaryasyonId };
    const stok = Math.max(0, Math.floor(Number(s.stok)));
    if (m.stokGonder && (s.sonStok === null || Number(s.sonStok) !== stok)) d.stok = stok;
    const fiyat = posFiyati({ satisFiyatiKurus: s.satisFiyatiKurus, kdvDahil: s.kdvDahil, kdvOrani: s.kdvOrani });
    if (m.fiyatGonder && fiyat > 0 && s.sonFiyat !== fiyat) d.fiyat = fiyat;
    if (d.stok !== undefined || d.fiyat !== undefined) degisimler.push(d);
  }
  if (degisimler.length === 0) return { gonderilen: 0 };

  const b = baglanti(m);
  const govde = (d: Degisim, id: string) => ({
    id: Number(id),
    ...(d.stok !== undefined ? { manage_stock: true, stock_quantity: d.stok } : {}),
    ...(d.fiyat !== undefined ? { regular_price: (d.fiyat / 100).toFixed(2) } : {}),
  });
  // Basit ürünler tek toplu istekte, varyasyonlar üst ürün başına toplu (Woo sınırı istek başına 100)
  const basit = degisimler.filter((d) => !d.uzakVaryasyonId);
  for (let i = 0; i < basit.length; i += 100) {
    await woo(b, "POST", "products/batch", { govde: { update: basit.slice(i, i + 100).map((d) => govde(d, d.uzakUrunId)) } });
  }
  const ustler = new Map<string, Degisim[]>();
  for (const d of degisimler.filter((x) => x.uzakVaryasyonId)) ustler.set(d.uzakUrunId, [...(ustler.get(d.uzakUrunId) ?? []), d]);
  for (const [ust, liste] of ustler) {
    for (let i = 0; i < liste.length; i += 100) {
      await woo(b, "POST", `products/${ust}/variations/batch`, { govde: { update: liste.slice(i, i + 100).map((d) => govde(d, d.uzakVaryasyonId)) } });
    }
  }
  await vt(async (tx) => {
    for (const d of degisimler) {
      await tx
        .update(eticaretUrunEslesmeleri)
        .set({
          ...(d.stok !== undefined ? { sonGonderilenStok: String(d.stok) } : {}),
          ...(d.fiyat !== undefined ? { sonGonderilenFiyatKurus: d.fiyat } : {}),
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

/* --------------------------------------------------------------------------
 *  Sipariş alma (mağaza → ERP)
 * ------------------------------------------------------------------------ */

/** Belge satırı için KDV oranı: Woo vergi hesapladıysa oradan, yoksa ERP ürününün oranı ya da varsayılan */
function oranYakinlastir(oran: number, oranlar: number[]): number {
  return oranlar.reduce((en, o) => (Math.abs(o - oran) < Math.abs(en - oran) ? o : en), oranlar[0] ?? 20);
}

/**
 * Tek bir Woo siparişini ERP'ye satış belgesi olarak yazar (aynı sipariş ikinci kez yazılmaz).
 * Müşteri e-postasıyla cari bulunur, yoksa açılır. Döndürür: oluşturulan belge kimliği ya da null (atlandı).
 */
export async function siparisIsle(tx: Tx, m: Magaza, s: WooSiparis): Promise<string | null> {
  if (!ALINAN_DURUMLAR.has(s.status)) return null;
  const [kayit] = await tx
    .insert(eticaretSiparisleri)
    .values({
      firmaId: m.firmaId,
      magazaId: m.id,
      uzakId: String(s.id),
      uzakNo: s.number,
      uzakDurum: s.status,
      musteri: [s.billing.first_name, s.billing.last_name].filter(Boolean).join(" ") || s.billing.email || null,
      toplamKurus: tlKurus(s.total),
      tarih: new Date(s.date_created_gmt + "Z"),
    })
    .onConflictDoNothing()
    .returning({ id: eticaretSiparisleri.id });
  if (!kayit) {
    // Zaten alınmış: yalnız mağazadaki durumu güncelle
    await tx
      .update(eticaretSiparisleri)
      .set({ uzakDurum: s.status })
      .where(and(eq(eticaretSiparisleri.magazaId, m.id), eq(eticaretSiparisleri.uzakId, String(s.id))));
    return null;
  }
  const k = await arkaPlanKiracisi(tx, m.firmaId, m.kullaniciId);

  // Cari: e-posta ile bul, yoksa aç
  const ad = [s.billing.first_name, s.billing.last_name].filter(Boolean).join(" ").trim();
  const unvan = (s.billing.company || ad || s.billing.email || `Web müşterisi #${s.number}`).slice(0, 250);
  const eposta = s.billing.email?.trim().toLowerCase() || null;
  let cariId: string | undefined;
  if (eposta) {
    const [c] = await tx.select({ id: cariler.id }).from(cariler).where(and(isNull(cariler.deletedAt), sql`lower(${cariler.eposta}) = ${eposta}`)).limit(1);
    cariId = c?.id;
  }
  if (!cariId) {
    cariId = await cariKaydet(
      tx,
      k,
      cariSemasi.parse({
        tip: "musteri",
        unvan: unvan.length >= 2 ? unvan : `Web müşterisi #${s.number}`,
        eposta: eposta && z.string().email().safeParse(eposta).success ? eposta : "",
        telefon: s.billing.phone?.slice(0, 30) ?? "",
        adres: [s.billing.address_1, s.billing.address_2, s.billing.postcode].filter(Boolean).join(" ").slice(0, 1000),
        il: s.billing.city?.slice(0, 50) ?? "",
        notlar: `${m.ad} mağazasından otomatik açıldı`,
      }),
    );
  }

  // Satırlar
  const eslesmeler = await tx
    .select({ urunId: eticaretUrunEslesmeleri.urunId, uzakUrunId: eticaretUrunEslesmeleri.uzakUrunId, uzakVaryasyonId: eticaretUrunEslesmeleri.uzakVaryasyonId, oran: kdvOranlari.oran })
    .from(eticaretUrunEslesmeleri)
    .innerJoin(urunler, eq(urunler.id, eticaretUrunEslesmeleri.urunId))
    .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
    .where(eq(eticaretUrunEslesmeleri.magazaId, m.id));
  const harita = new Map(eslesmeler.map((e) => [`${e.uzakUrunId}:${e.uzakVaryasyonId}`, e]));
  const oranlar = (await tx.select({ oran: kdvOranlari.oran, varsayilan: kdvOranlari.varsayilan }).from(kdvOranlari).where(eq(kdvOranlari.aktif, true)));
  const varsayilanOran = oranlar.find((o) => o.varsayilan)?.oran ?? 20;
  const oranListesi = [0, ...oranlar.map((o) => o.oran)];
  const vergiVar = Number(s.total_tax) > 0;

  let eslesmeyen = 0;
  const satir = (aciklama: string, miktar: number, toplamTl: string, vergiTl: string, urunId: string | null, urunOrani?: number) => {
    const net = Number(toplamTl);
    const vergi = Number(vergiTl);
    // Woo vergiyi hesapladıysa: KDV hariç fiyat + o oran. Hesaplamadıysa (Türkiye'de yaygın): fiyat KDV dahildir.
    const oran = vergiVar ? (net > 0 ? oranYakinlastir((vergi / net) * 100, oranListesi) : 0) : (urunOrani ?? varsayilanOran);
    const birim = net / miktar; // Woo satır toplamı (indirim sonrası) / miktar
    return {
      urunId,
      aciklama: aciklama.slice(0, 500) || "Ürün",
      miktar: String(miktar),
      birim: "ADET",
      birimFiyat: Math.max(0, Math.round(birim * 100) / 100),
      iskontoYuzde: 0,
      kdvOrani: oran,
    };
  };
  const satirlar = s.line_items
    .filter((l) => l.quantity > 0)
    .map((l) => {
      const e = harita.get(`${l.product_id}:${l.variation_id ? l.variation_id : ""}`) ?? harita.get(`${l.product_id}:`);
      if (!e) eslesmeyen++;
      return satir(`${l.name}${l.sku ? ` (${l.sku})` : ""}`, l.quantity, l.total, l.total_tax, e?.urunId ?? null, e?.oran);
    });
  for (const k2 of s.shipping_lines) if (Number(k2.total) > 0) satirlar.push(satir(`Kargo: ${k2.method_title}`, 1, k2.total, k2.total_tax, null));
  for (const f of s.fee_lines) if (Number(f.total) > 0) satirlar.push(satir(f.name, 1, f.total, f.total_tax, null));
  if (satirlar.length === 0) throw new KullaniciHatasi("Siparişte satır yok");

  const tarih = new Date(new Date(s.date_created_gmt + "Z").getTime() + 3 * 3600_000).toISOString().slice(0, 10);
  const belgeTuru = m.siparisBelgeTuru === "fatura" ? "fatura" : "siparis";
  const belgeId = await belgeKaydet(
    tx,
    k,
    belgeSemasi.parse({
      tur: belgeTuru,
      yon: "satis",
      cariId,
      depoId: m.depoId ?? "",
      tarih,
      kdvDahilFiyat: !vergiVar,
      notlar: [`${m.ad} siparişi #${s.number}`, s.payment_method_title ? `Ödeme: ${s.payment_method_title}` : null, s.customer_note ? `Müşteri notu: ${s.customer_note}` : null]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 2000),
      satirlar,
    }),
  );
  // Fatura onaylanınca stoktan düşer; eşleşmeyen ürün varsa taslak bırakılır (kontrol için)
  if (eslesmeyen === 0) await belgeOnayla(tx, k, belgeId);
  await tx
    .update(eticaretSiparisleri)
    .set({ belgeId, cariId, durum: eslesmeyen ? "eslesmeyen_urun" : "aktarildi", not: eslesmeyen ? `${eslesmeyen} satırdaki ürün ERP'de eşleşmedi; belge taslak bırakıldı.` : null })
    .where(eq(eticaretSiparisleri.id, kayit.id));
  return belgeId;
}

/**
 * Son senkrondan beri değişen siparişleri çeker ve işler. Her sipariş ayrı transaction: biri hata verirse
 * hata kaydedilir, diğerleri devam eder.
 */
export async function siparisleriAl(vt: Vt, m: Magaza, { gecmisGun }: { gecmisGun?: number } = {}): Promise<{ alinan: number; hatali: number }> {
  const b = baglanti(m);
  const baslangic = gecmisGun ? new Date(Date.now() - gecmisGun * 86_400_000) : (m.sonSiparisSenkron ?? new Date(Date.now() - 86_400_000));
  // Saat farkı ve gecikmelere karşı 10 dakika geriden başla (tekrar gelen siparişler yazılmaz)
  const after = new Date(baslangic.getTime() - 10 * 60_000).toISOString().slice(0, 19);
  let alinan = 0;
  let hatali = 0;
  let enSon = m.sonSiparisSenkron ?? baslangic;
  for (let sayfa = 1; sayfa <= 20; sayfa++) {
    const { veri, toplamSayfa } = await woo<WooSiparis[]>(b, "GET", "orders", {
      sorgu: { per_page: 50, page: sayfa, modified_after: after, orderby: "modified", order: "asc", dates_are_gmt: "true" },
    });
    for (const s of veri) {
      const degisim = new Date(s.date_modified_gmt + "Z");
      if (degisim > enSon) enSon = degisim;
      try {
        const id = await vt((tx) => siparisIsle(tx, m, s));
        if (id) alinan++;
      } catch (e) {
        hatali++;
        const mesaj = e instanceof Error ? e.message : "Bilinmeyen hata";
        await vt((tx) =>
          tx
            .insert(eticaretSiparisleri)
            .values({ firmaId: m.firmaId, magazaId: m.id, uzakId: String(s.id), uzakNo: s.number, uzakDurum: s.status, toplamKurus: tlKurus(s.total), tarih: new Date(s.date_created_gmt + "Z"), durum: "hata", not: mesaj.slice(0, 500) })
            .onConflictDoNothing(),
        ).catch(() => undefined);
      }
    }
    if (sayfa >= toplamSayfa) break;
  }
  await vt((tx) => tx.update(eticaretMagazalari).set({ sonSiparisSenkron: enSon > new Date() ? new Date() : enSon }).where(eq(eticaretMagazalari.id, m.id)));
  return { alinan, hatali };
}

/** Hata alan siparişi yeniden denemek için kaydını siler (bir sonraki senkronda tekrar gelir) */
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
