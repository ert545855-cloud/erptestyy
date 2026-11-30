import "server-only";
import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { belgeler, belgeSatirlari, cariler, disAktarimlar, urunler } from "@/db/schema";
import { KullaniciHatasi } from "@/lib/islem";
import { hesapHatasi, kimlikCoz, kullanilabilirHesap } from "@/modules/baglanti/servis";
import { parasut, type JsonApi } from "@/modules/baglanti/servisler/parasut";
import type { KimlikDegerleri } from "@/modules/baglanti/tanim";

export type Vt = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
const HEDEF = "parasut";

/** Onaylanan fatura Paraşüt kuyruğuna (hesap bağlıysa) */
export async function kuyrugaEkle(tx: Tx, firmaId: string, belgeId: string) {
  if (!(await kullanilabilirHesap(tx, "parasut", "parasut"))) return false;
  const [b] = await tx.select({ tur: belgeler.tur, durum: belgeler.durum }).from(belgeler).where(eq(belgeler.id, belgeId));
  if (b?.tur !== "fatura" || b.durum === "taslak" || b.durum === "iptal") return false;
  await tx.insert(disAktarimlar).values({ firmaId, hedef: HEDEF, belgeId }).onConflictDoNothing();
  return true;
}

/** Bir tarih aralığındaki onaylı faturaları kuyruğa ekler (önceden aktarılanlar atlanır) */
export async function gecmisiKuyrugaEkle(tx: Tx, firmaId: string, baslangic: string, bitis: string) {
  if (!(await kullanilabilirHesap(tx, "parasut", "parasut"))) throw new KullaniciHatasi("Önce Paraşüt hesabınızı bağlayın.");
  if (bitis < baslangic) throw new KullaniciHatasi("Bitiş tarihi başlangıçtan önce olamaz.");
  const liste = await tx
    .select({ id: belgeler.id })
    .from(belgeler)
    .where(and(eq(belgeler.tur, "fatura"), inArray(belgeler.durum, ["onaylandi", "donusturuldu"]), gte(belgeler.tarih, baslangic), lte(belgeler.tarih, bitis)))
    .limit(2000);
  if (liste.length === 0) return 0;
  const r = await tx
    .insert(disAktarimlar)
    .values(liste.map((x) => ({ firmaId, hedef: HEDEF, belgeId: x.id })))
    .onConflictDoNothing()
    .returning({ id: disAktarimlar.id });
  return r.length;
}

export async function sonAktarimlar(tx: Tx, limit = 50) {
  return tx
    .select({
      id: disAktarimlar.id,
      belgeId: disAktarimlar.belgeId,
      belgeNo: belgeler.belgeNo,
      yon: belgeler.yon,
      tarih: belgeler.tarih,
      toplam: belgeler.genelToplamKurus,
      durum: disAktarimlar.durum,
      hata: disAktarimlar.hata,
      uzakId: disAktarimlar.uzakId,
      deneme: disAktarimlar.denemeSayisi,
      zaman: sql<Date>`coalesce(${disAktarimlar.aktarildiAt}, ${disAktarimlar.createdAt})`,
    })
    .from(disAktarimlar)
    .innerJoin(belgeler, eq(belgeler.id, disAktarimlar.belgeId))
    .where(eq(disAktarimlar.hedef, HEDEF))
    .orderBy(desc(disAktarimlar.createdAt))
    .limit(limit);
}

export async function aktarimOzeti(tx: Tx) {
  const r = await tx
    .select({ durum: disAktarimlar.durum, n: sql<number>`count(*)::int` })
    .from(disAktarimlar)
    .where(eq(disAktarimlar.hedef, HEDEF))
    .groupBy(disAktarimlar.durum);
  return Object.fromEntries(r.map((x) => [x.durum, x.n])) as Partial<Record<"beklemede" | "aktarildi" | "hata", number>>;
}

export async function yenidenDene(tx: Tx, id?: string) {
  await tx
    .update(disAktarimlar)
    .set({ durum: "beklemede", sonrakiDeneme: new Date(), denemeSayisi: 0, hata: null })
    .where(and(eq(disAktarimlar.durum, "hata"), id ? eq(disAktarimlar.id, id) : sql`true`));
}

/* ------------------------------ Paraşüt'e gönderim ------------------------------ */

type Onbellek = { cari: Map<string, string>; urun: Map<string, string> };

async function cariBul(k: KimlikDegerleri, o: Onbellek, c: typeof cariler.$inferSelect, hesapTuru: "customer" | "supplier"): Promise<string> {
  const anahtar = c.id;
  const var_ = o.cari.get(anahtar);
  if (var_) return var_;
  const vkn = (c.vergiNo || c.tcKimlikNo || "").replace(/\D/g, "");
  let bulunan: JsonApi | undefined;
  if (vkn) {
    const r = await parasut<{ data: JsonApi[] }>(k, "GET", "/contacts", undefined, { "filter[tax_number]": vkn, "page[size]": "2" });
    bulunan = r.data[0];
  }
  if (!bulunan) {
    const r = await parasut<{ data: JsonApi<{ name?: string }>[] }>(k, "GET", "/contacts", undefined, { "filter[name]": c.unvan, "page[size]": "5" });
    bulunan = r.data.find((x) => (x.attributes.name ?? "").toLocaleLowerCase("tr-TR") === c.unvan.toLocaleLowerCase("tr-TR"));
  }
  if (!bulunan) {
    const sirket = vkn.length === 10;
    const r = await parasut<{ data: JsonApi }>(k, "POST", "/contacts", {
      data: {
        type: "contacts",
        attributes: {
          name: c.unvan.slice(0, 250),
          contact_type: sirket ? "company" : "person",
          account_type: hesapTuru,
          ...(vkn ? { tax_number: vkn } : {}),
          ...(c.vergiDairesi ? { tax_office: c.vergiDairesi } : {}),
          ...(c.eposta ? { email: c.eposta } : {}),
          ...(c.telefon ? { phone: c.telefon } : {}),
          ...(c.adres ? { address: c.adres.slice(0, 250) } : {}),
          ...(c.il ? { city: c.il } : {}),
          ...(c.ilce ? { district: c.ilce } : {}),
        },
      },
    });
    bulunan = r.data;
  }
  o.cari.set(anahtar, bulunan.id);
  return bulunan.id;
}

async function urunBul(k: KimlikDegerleri, o: Onbellek, u: { id: string; ad: string; stokKodu: string | null }, kdv: number, birim: string, fiyat: number): Promise<string> {
  const var_ = o.urun.get(u.id);
  if (var_) return var_;
  const kod = (u.stokKodu || u.id.slice(0, 12)).slice(0, 60);
  const r = await parasut<{ data: JsonApi[] }>(k, "GET", "/products", undefined, { "filter[code]": kod, "page[size]": "2" });
  let id = r.data[0]?.id;
  if (!id) {
    const y = await parasut<{ data: JsonApi }>(k, "POST", "/products", {
      data: { type: "products", attributes: { name: u.ad.slice(0, 250), code: kod, vat_rate: kdv, unit: birim || "Adet", list_price: fiyat, currency: "TRL", inventory_tracking: false } },
    });
    id = y.data.id;
  }
  o.urun.set(u.id, id);
  return id;
}

/** Tek faturayı Paraşüt'e gönderir; döndürür: Paraşüt kayıt kimliği */
export async function faturaGonder(vt: Vt, k: KimlikDegerleri, belgeId: string, o: Onbellek = { cari: new Map(), urun: new Map() }): Promise<string> {
  const veri = await vt(async (tx) => {
    const [b] = await tx.select().from(belgeler).where(eq(belgeler.id, belgeId));
    if (!b) throw new KullaniciHatasi("Belge bulunamadı.");
    const [c] = b.cariId ? await tx.select().from(cariler).where(eq(cariler.id, b.cariId)) : [];
    const satirlar = await tx
      .select({ s: belgeSatirlari, urunAd: urunler.ad, stokKodu: urunler.stokKodu })
      .from(belgeSatirlari)
      .leftJoin(urunler, eq(urunler.id, belgeSatirlari.urunId))
      .where(eq(belgeSatirlari.belgeId, belgeId))
      .orderBy(asc(belgeSatirlari.sira));
    return { b, c, satirlar };
  });
  const { b, c, satirlar } = veri;
  if (b.tur !== "fatura") throw new KullaniciHatasi("Yalnız faturalar aktarılır.");
  if (!c) throw new KullaniciHatasi("Carisi olmayan fatura (ör. perakende POS satışı) Paraşüt'e aktarılmaz; günlük perakende satışları Paraşüt'te toplu girin.");
  const satis = b.yon === "satis";
  const cariId = await cariBul(k, o, c, satis ? "customer" : "supplier");
  const detaylar = [];
  for (const x of satirlar) {
    const fiyat = x.s.birimFiyatKurus / 100;
    const urunId = x.s.urunId && x.urunAd ? await urunBul(k, o, { id: x.s.urunId, ad: x.urunAd, stokKodu: x.stokKodu }, x.s.kdvOrani, x.s.birim, fiyat) : null;
    detaylar.push({
      type: satis ? "sales_invoice_details" : "purchase_bill_details",
      attributes: {
        quantity: Number(x.s.miktar),
        unit_price: fiyat,
        vat_rate: x.s.kdvOrani,
        description: x.s.aciklama.slice(0, 250),
        ...(x.s.iskontoYuzdeX100 > 0 ? { discount_type: "percentage", discount_value: x.s.iskontoYuzdeX100 / 100 } : {}),
      },
      ...(urunId ? { relationships: { product: { data: { id: urunId, type: "products" } } } } : {}),
    });
  }
  const vade = b.vadeTarihi ?? b.tarih;
  if (satis) {
    const r = await parasut<{ data: JsonApi }>(k, "POST", "/sales_invoices", {
      data: {
        type: "sales_invoices",
        attributes: { item_type: "invoice", description: `${b.belgeNo}${b.notlar ? ` · ${b.notlar.slice(0, 180)}` : ""}`, issue_date: b.tarih, due_date: vade, currency: "TRL" },
        relationships: { contact: { data: { id: cariId, type: "contacts" } }, details: { data: detaylar } },
      },
    });
    return r.data.id;
  }
  const r = await parasut<{ data: JsonApi }>(k, "POST", "/purchase_bills", {
    data: {
      type: "purchase_bills",
      attributes: { item_type: "purchase_bill", description: b.notlar?.slice(0, 200) ?? b.belgeNo, issue_date: b.tarih, due_date: vade, invoice_no: b.belgeNo, currency: "TRL" },
      relationships: { supplier: { data: { id: cariId, type: "contacts" } }, details: { data: detaylar } },
    },
  });
  return r.data.id;
}

/** Kuyruktaki faturaları gönderir (5 dakikada bir). Hata: üstel bekleme, 8 denemeden sonra "hata". */
export async function bekleyenleriAktar(vt: Vt, enFazla = 20) {
  const hesap = await vt((tx) => kullanilabilirHesap(tx, "parasut", "parasut"));
  if (!hesap) return { aktarilan: 0, hatali: 0 };
  const k = kimlikCoz(hesap);
  const liste = await vt((tx) =>
    tx
      .select()
      .from(disAktarimlar)
      .where(and(eq(disAktarimlar.hedef, HEDEF), eq(disAktarimlar.durum, "beklemede"), lte(disAktarimlar.sonrakiDeneme, new Date())))
      .orderBy(asc(disAktarimlar.createdAt))
      .limit(enFazla),
  );
  const o: Onbellek = { cari: new Map(), urun: new Map() };
  let aktarilan = 0;
  let hatali = 0;
  for (const a of liste) {
    try {
      const uzakId = await faturaGonder(vt, k, a.belgeId, o);
      await vt((tx) => tx.update(disAktarimlar).set({ durum: "aktarildi", uzakId, hata: null, aktarildiAt: new Date() }).where(eq(disAktarimlar.id, a.id)));
      aktarilan++;
    } catch (e) {
      hatali++;
      const mesaj = (e as Error).message.slice(0, 500);
      const deneme = a.denemeSayisi + 1;
      // Kalıcı veri hataları (ör. carisiz fatura) bir daha denenmez
      const kalici = e instanceof KullaniciHatasi || deneme >= 8;
      await vt((tx) =>
        tx
          .update(disAktarimlar)
          .set({ durum: kalici ? "hata" : "beklemede", hata: mesaj, denemeSayisi: deneme, sonrakiDeneme: new Date(Date.now() + Math.min(6 * 3600_000, 5 * 60_000 * 2 ** deneme)) })
          .where(eq(disAktarimlar.id, a.id)),
      );
      if (/oturumu açılamadı|şifresi hatalı|anahtarı hatalı|yetkisi yok/.test(mesaj)) {
        await hesapHatasi(vt, hesap.id, mesaj).catch(() => undefined);
        break;
      }
    }
  }
  if (aktarilan > 0) await hesapHatasi(vt, hesap.id, null).catch(() => undefined);
  return { aktarilan, hatali };
}
