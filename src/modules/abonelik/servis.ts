import "server-only";
import { and, asc, desc, eq, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { sistemIslemi, type Tx } from "@/db";
import { abonelikler, abonelikOdemeleri, firmalar, iyzicoOlaylari, kullanicilar, paketler } from "@/db/schema";
import type { Kiraci } from "@/modules/kiraci/baglam";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import { yoneticiler } from "@/eklentiler/ortak";
import { firmaAdresi } from "@/lib/adresler";
import { env } from "@/lib/env";
import { tarihYazi } from "@/lib/tarih";
import {
  abonelikIptal,
  abonelikYukselt,
  checkoutBaslat,
  checkoutSonucu,
  IyzicoHatasi,
  kartGuncellemeBaslat,
  type IyzicoWebhook,
} from "./iyzico";

export const EK_SURE_GUN = 7;

/** Kiracı ekranı: paketler + mevcut abonelik + ödeme geçmişi (RLS altında) */
export async function abonelikOzeti(tx: Tx) {
  const [ab] = await tx
    .select({ ab: abonelikler, paket: paketler })
    .from(abonelikler)
    .innerJoin(paketler, eq(paketler.id, abonelikler.paketId))
    .limit(1);
  const [liste, odemeler] = await Promise.all([
    tx.select().from(paketler).where(eq(paketler.aktif, true)).orderBy(asc(paketler.sira)),
    tx.select().from(abonelikOdemeleri).orderBy(desc(abonelikOdemeleri.odemeTarihi)).limit(50),
  ]);
  return { abonelik: ab ?? null, paketler: liste, odemeler };
}

function adSoyadBol(ad: string) {
  const p = ad.trim().split(/\s+/);
  return { ad: p.slice(0, -1).join(" ") || p[0] || "Ad", soyad: p.length > 1 ? p.at(-1)! : "Soyad" };
}

/** iyzico ödeme formunu başlatır; dönen checkoutFormContent sayfaya gömülür */
export async function odemeBaslat(k: Kiraci, paketKod: string, periyot: "aylik" | "yillik") {
  return sistemIslemi(async (tx) => {
    const [p] = await tx.select().from(paketler).where(and(eq(paketler.kod, paketKod), eq(paketler.aktif, true)));
    if (!p) throw new IyzicoHatasi("Paket bulunamadı");
    const planRef = periyot === "yillik" ? p.iyzicoYillikPlanRef : p.iyzicoAylikPlanRef;
    if (!planRef) throw new IyzicoHatasi("Bu paket için iyzico ödeme planı tanımlanmamış (süper admin → paketler)");
    const [f] = await tx.select().from(firmalar).where(eq(firmalar.id, k.firma.id));
    const [u] = await tx.select().from(kullanicilar).where(eq(kullanicilar.id, k.kullanici.id));
    const { ad, soyad } = adSoyadBol(u?.name ?? k.kullanici.ad);
    const tel = (u?.telefon ?? f?.telefon ?? "").replace(/\D/g, "").replace(/^0/, "").replace(/^90/, "");
    const r = await checkoutBaslat({
      planRef,
      conversationId: `${k.firma.id}:${paketKod}:${periyot}`,
      callbackUrl: `${env().APP_URL}/api/iyzico/donus?firma=${encodeURIComponent(k.firma.altAlanAdi)}&paket=${paketKod}&periyot=${periyot}`,
      musteri: {
        name: ad,
        surname: soyad,
        email: u?.email ?? k.kullanici.eposta,
        gsmNumber: tel ? `+90${tel}` : "+905000000000",
        // T.C. kimlik/VKN yoksa iyzico'nun kabul ettiği yer tutucu (canlıda firma VKN'si önerilir)
        identityNumber: f?.vergiNo && /^\d{10,11}$/.test(f.vergiNo) ? f.vergiNo : "11111111111",
        billingAddress: { contactName: `${ad} ${soyad}`, city: "İstanbul", country: "Türkiye", address: f?.adres ?? "Adres girilmemiş" },
      },
    });
    return r.checkoutFormContent;
  });
}

/** iyzico ödeme formu dönüşü: abonelik aktifleştirilir */
export async function odemeDonusu(p: { slug: string; token: string; paketKod: string; periyot: "aylik" | "yillik" }) {
  const sonuc = await checkoutSonucu(p.token);
  const d = sonuc.data;
  return sistemIslemi(async (tx) => {
    const [f] = await tx.select({ id: firmalar.id }).from(firmalar).where(sql`lower(${firmalar.altAlanAdi}) = ${p.slug.toLowerCase()}`);
    if (!f) throw new IyzicoHatasi("Firma bulunamadı");
    const [pk] = await tx.select().from(paketler).where(eq(paketler.kod, p.paketKod));
    if (!pk) throw new IyzicoHatasi("Paket bulunamadı");
    const planBekleniyor = p.periyot === "yillik" ? pk.iyzicoYillikPlanRef : pk.iyzicoAylikPlanRef;
    if (planBekleniyor && d.pricingPlanReferenceCode && d.pricingPlanReferenceCode !== planBekleniyor) {
      throw new IyzicoHatasi("Ödeme planı eşleşmiyor");
    }
    const bas = new Date(d.startDate ?? Date.now());
    const bit = d.endDate ? new Date(d.endDate) : new Date(bas.getTime() + (p.periyot === "yillik" ? 365 : 30) * 86_400_000);
    await tx
      .update(abonelikler)
      .set({
        paketId: pk.id,
        periyot: p.periyot,
        durum: "aktif",
        iyzicoAbonelikRef: d.referenceCode,
        iyzicoMusteriRef: d.customerReferenceCode,
        donemBaslangic: bas,
        donemBitis: bit,
        ekSureBitis: null,
        iptalAt: null,
      })
      .where(eq(abonelikler.firmaId, f.id));
    await tx.update(firmalar).set({ durum: "aktif" }).where(and(eq(firmalar.id, f.id), eq(firmalar.durum, "salt_okunur")));
    return f.id;
  });
}

export async function kartGuncelle(k: Kiraci) {
  const ref = await sistemIslemi(async (tx) => {
    const [a] = await tx.select({ ref: abonelikler.iyzicoAbonelikRef }).from(abonelikler).where(eq(abonelikler.firmaId, k.firma.id));
    return a?.ref;
  });
  if (!ref) throw new IyzicoHatasi("Aktif bir iyzico aboneliği yok");
  const r = await kartGuncellemeBaslat({ abonelikRef: ref, callbackUrl: `${firmaAdresi(k.firma.altAlanAdi, "/abonelik")}?kart=guncellendi` });
  return r.checkoutFormContent;
}

export async function paketDegistir(k: Kiraci, paketKod: string) {
  return sistemIslemi(async (tx) => {
    const [a] = await tx.select().from(abonelikler).where(eq(abonelikler.firmaId, k.firma.id));
    const [p] = await tx.select().from(paketler).where(and(eq(paketler.kod, paketKod), eq(paketler.aktif, true)));
    if (!a || !p) throw new IyzicoHatasi("Abonelik veya paket bulunamadı");
    if (!a.iyzicoAbonelikRef) throw new IyzicoHatasi("Önce ödeme yöntemi ekleyerek abone olun");
    // Kullanıcı limiti kontrolü (düşürmede)
    if (p.kullaniciLimiti !== null) {
      const [n] = await tx.execute<{ n: number }>(sql`select count(*)::int as n from erp.uyelikler u join erp.roller r on r.id = u.rol_id where u.firma_id = ${k.firma.id} and u.aktif and r.kod <> 'muhasebe'`) as unknown as { n: number }[];
      if ((n?.n ?? 0) > p.kullaniciLimiti) throw new IyzicoHatasi(`Bu pakete geçmek için aktif kullanıcı sayısını ${p.kullaniciLimiti}'e düşürün`);
    }
    const planRef = a.periyot === "yillik" ? p.iyzicoYillikPlanRef : p.iyzicoAylikPlanRef;
    if (!planRef) throw new IyzicoHatasi("Paket için ödeme planı tanımlı değil");
    const r = await abonelikYukselt(a.iyzicoAbonelikRef, planRef);
    await tx
      .update(abonelikler)
      .set({ paketId: p.id, iyzicoAbonelikRef: r.data?.referenceCode ?? a.iyzicoAbonelikRef })
      .where(eq(abonelikler.id, a.id));
  });
}

export async function abonelikIptalEt(k: Kiraci) {
  return sistemIslemi(async (tx) => {
    const [a] = await tx.select().from(abonelikler).where(eq(abonelikler.firmaId, k.firma.id));
    if (!a) throw new IyzicoHatasi("Abonelik bulunamadı");
    if (a.iyzicoAbonelikRef) await abonelikIptal(a.iyzicoAbonelikRef);
    await tx.update(abonelikler).set({ iptalAt: new Date() }).where(eq(abonelikler.id, a.id));
  }, k.kullanici.id);
}

/**
 * iyzico webhook işleme — idempotent (aynı olay+referans ikinci kez işlenmez).
 * Başarılı ödeme: dönem uzatılır, hesap aktifleşir.
 * Başarısız ödeme: 7 gün ek süre + uyarı e-postası; süre sonunda cron salt okunura alır.
 */
export async function webhookIsle(w: IyzicoWebhook, imzaGecerli: boolean) {
  return sistemIslemi(async (tx) => {
    const referans = `${w.subscriptionReferenceCode}:${w.orderReferenceCode}:${w.iyziReferenceCode}`;
    const [olay] = await tx
      .insert(iyzicoOlaylari)
      .values({ olayTipi: w.iyziEventType, referans, imzaGecerli, hamVeri: w })
      .onConflictDoNothing()
      .returning({ id: iyzicoOlaylari.id });
    if (!olay) return { durum: "tekrar" as const };
    if (!imzaGecerli) {
      await tx.update(iyzicoOlaylari).set({ hata: "İmza geçersiz" }).where(eq(iyzicoOlaylari.id, olay.id));
      return { durum: "imza_gecersiz" as const };
    }

    const [a] = await tx
      .select({ ab: abonelikler, paket: paketler })
      .from(abonelikler)
      .innerJoin(paketler, eq(paketler.id, abonelikler.paketId))
      .where(eq(abonelikler.iyzicoAbonelikRef, w.subscriptionReferenceCode));
    if (!a) {
      await tx.update(iyzicoOlaylari).set({ hata: "Abonelik bulunamadı", islendiAt: new Date() }).where(eq(iyzicoOlaylari.id, olay.id));
      return { durum: "bulunamadi" as const };
    }
    const tutar = a.ab.periyot === "yillik" ? a.paket.yillikFiyatKurus : a.paket.aylikFiyatKurus;

    if (w.iyziEventType === "subscription.order.success") {
      const bas = a.ab.donemBitis && a.ab.donemBitis > new Date() ? a.ab.donemBitis : new Date();
      const bit = new Date(bas.getTime() + (a.ab.periyot === "yillik" ? 365 : 30) * 86_400_000);
      await tx
        .update(abonelikler)
        .set({ durum: "aktif", donemBaslangic: bas, donemBitis: bit, ekSureBitis: null, sonUyariAt: null })
        .where(eq(abonelikler.id, a.ab.id));
      await tx.update(firmalar).set({ durum: "aktif" }).where(and(eq(firmalar.id, a.ab.firmaId), eq(firmalar.durum, "salt_okunur")));
      await tx.insert(abonelikOdemeleri).values({
        firmaId: a.ab.firmaId,
        abonelikId: a.ab.id,
        tutarKurus: tutar,
        durum: "basarili",
        iyzicoOdemeRef: w.orderReferenceCode,
        hamVeri: w,
      });
    } else if (w.iyziEventType === "subscription.order.failure") {
      const ekSure = a.ab.ekSureBitis ?? new Date(Date.now() + EK_SURE_GUN * 86_400_000);
      await tx.update(abonelikler).set({ durum: "gecikmede", ekSureBitis: ekSure, sonUyariAt: new Date() }).where(eq(abonelikler.id, a.ab.id));
      await tx.insert(abonelikOdemeleri).values({
        firmaId: a.ab.firmaId,
        abonelikId: a.ab.id,
        tutarKurus: tutar,
        durum: "basarisiz",
        iyzicoOdemeRef: w.orderReferenceCode,
        hamVeri: w,
      });
      await uyar(tx, a.ab.firmaId, "odeme_basarisiz", { ek_sure_bitis: tarihYazi(ekSure) });
    }
    await tx.update(iyzicoOlaylari).set({ islendiAt: new Date() }).where(eq(iyzicoOlaylari.id, olay.id));
    return { durum: "islendi" as const };
  });
}

async function uyar(tx: Tx, firmaId: string, sablon: "odeme_basarisiz" | "deneme_bitiyor" | "hesap_salt_okunur", veri: Record<string, string>) {
  const [f] = await tx.select({ slug: firmalar.altAlanAdi }).from(firmalar).where(eq(firmalar.id, firmaId));
  if (!f) return;
  for (const y of await yoneticiler(tx, firmaId)) {
    await epostaKuyrugaEkle(tx, { firmaId, alici: y.eposta, sablon, veri: { ...veri, baglanti: firmaAdresi(f.slug, "/abonelik") } });
  }
}

/** Günlük abonelik bakımı (cron) */
export async function gunlukAbonelikKontrolu() {
  const ozet = { denemeBitti: 0, denemeUyari: 0, saltOkunur: 0, gecikmeUyari: 0, iptalEdildi: 0 };
  if (!env().BILLING_ENABLED) return ozet;
  await sistemIslemi(async (tx) => {
    const simdi = new Date();
    const ucGunSonra = new Date(Date.now() + 3 * 86_400_000);
    const ikiGunOnce = new Date(Date.now() - 2 * 86_400_000);

    // 1) Deneme bitti → salt okunur
    const bitenler = await tx
      .update(abonelikler)
      .set({ durum: "salt_okunur" })
      .where(and(eq(abonelikler.durum, "deneme"), lt(abonelikler.denemeBitis, simdi)))
      .returning({ firmaId: abonelikler.firmaId });
    for (const b of bitenler) {
      await tx.update(firmalar).set({ durum: "salt_okunur" }).where(and(eq(firmalar.id, b.firmaId), eq(firmalar.durum, "aktif")));
      await uyar(tx, b.firmaId, "hesap_salt_okunur", {});
    }
    ozet.denemeBitti = bitenler.length;

    // 2) Denemenin bitmesine ≤3 gün: bir kez uyar
    const yaklasan = await tx
      .update(abonelikler)
      .set({ sonUyariAt: simdi })
      .where(and(eq(abonelikler.durum, "deneme"), lt(abonelikler.denemeBitis, ucGunSonra), isNull(abonelikler.sonUyariAt)))
      .returning({ firmaId: abonelikler.firmaId, bitis: abonelikler.denemeBitis });
    for (const y of yaklasan) {
      const gun = Math.max(0, Math.ceil(((y.bitis?.getTime() ?? 0) - Date.now()) / 86_400_000));
      await uyar(tx, y.firmaId, "deneme_bitiyor", { gun: String(gun), bitis: tarihYazi(y.bitis) });
    }
    ozet.denemeUyari = yaklasan.length;

    // 3) Ek süre doldu → salt okunur (veri silinmez)
    const gecikenler = await tx
      .update(abonelikler)
      .set({ durum: "salt_okunur" })
      .where(and(eq(abonelikler.durum, "gecikmede"), lt(abonelikler.ekSureBitis, simdi)))
      .returning({ firmaId: abonelikler.firmaId });
    for (const g of gecikenler) {
      await tx.update(firmalar).set({ durum: "salt_okunur" }).where(and(eq(firmalar.id, g.firmaId), eq(firmalar.durum, "aktif")));
      await uyar(tx, g.firmaId, "hesap_salt_okunur", {});
    }
    ozet.saltOkunur = gecikenler.length;

    // 4) Ek süredekilere 2 günde bir hatırlatma
    const hatirlatma = await tx
      .update(abonelikler)
      .set({ sonUyariAt: simdi })
      .where(and(eq(abonelikler.durum, "gecikmede"), lt(abonelikler.sonUyariAt, ikiGunOnce)))
      .returning({ firmaId: abonelikler.firmaId, ekSure: abonelikler.ekSureBitis });
    for (const h of hatirlatma) await uyar(tx, h.firmaId, "odeme_basarisiz", { ek_sure_bitis: tarihYazi(h.ekSure) });
    ozet.gecikmeUyari = hatirlatma.length;

    // 5) İptal edilmiş ve dönemi bitmiş → iptal + salt okunur
    const iptaller = await tx
      .update(abonelikler)
      .set({ durum: "iptal" })
      .where(and(isNotNull(abonelikler.iptalAt), lt(abonelikler.donemBitis, simdi), sql`${abonelikler.durum} <> 'iptal'`))
      .returning({ firmaId: abonelikler.firmaId });
    for (const i of iptaller) {
      await tx.update(firmalar).set({ durum: "salt_okunur" }).where(and(eq(firmalar.id, i.firmaId), eq(firmalar.durum, "aktif")));
    }
    ozet.iptalEdildi = iptaller.length;
  });
  return ozet;
}
