import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { after } from "next/server";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { sistemIslemi, type Tx } from "@/db";
import { epostaKuyrugu, epostaSablonlari, firmaAyarlari, firmalar, type FirmaSmtp } from "@/db/schema";
import { env } from "@/lib/env";
import { coz } from "@/lib/sifreleme";
import { epostaCercevesi, SISTEM_SABLONLARI, sablonDoldur, type SablonKodu } from "./sablonlar";

let sistemTasiyici: Transporter | null = null;

function sistemSmtp(): Transporter {
  if (sistemTasiyici) return sistemTasiyici;
  const e = env();
  sistemTasiyici = nodemailer.createTransport({
    host: e.SMTP_HOST,
    port: e.SMTP_PORT,
    secure: e.SMTP_SECURE,
    auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASS } : undefined,
  });
  return sistemTasiyici;
}

function firmaSmtp(s: FirmaSmtp): Transporter {
  return nodemailer.createTransport({
    host: s.host,
    port: s.port,
    secure: s.guvenli,
    auth: { user: s.kullanici, pass: coz(s.parolaSifreli) },
  });
}

export type EpostaIstegi = {
  firmaId: string | null;
  alici: string;
  sablon: SablonKodu;
  veri: Record<string, string | number>;
  ekler?: { ad: string; base64: string; tur: string }[];
};

/**
 * Şablonu (firma özel şablonu varsa onu) doldurur ve kuyruğa yazar.
 * Kuyruk aynı transaction içinde yazıldığı için iş geri alınırsa e-posta da gitmez.
 * tx: çağıranın transaction'ı (kiracı veya sistem).
 */
export async function epostaKuyrugaEkle(tx: Tx, istek: EpostaIstegi): Promise<string> {
  const sistem = SISTEM_SABLONLARI[istek.sablon];
  let konu = sistem.konu;
  let govde = sistem.govde;
  let firmaAdi = env().PRODUCT_NAME;
  let anaRenk: string | undefined;
  let logo: string | null | undefined;

  if (istek.firmaId) {
    const [ozel] = await tx
      .select()
      .from(epostaSablonlari)
      .where(and(eq(epostaSablonlari.firmaId, istek.firmaId), eq(epostaSablonlari.kod, istek.sablon)))
      .limit(1);
    if (ozel) {
      konu = ozel.konu;
      govde = ozel.govde;
    }
    const [f] = await tx
      .select({ ad: firmalar.ad, logo: firmalar.logoUrl, tema: firmaAyarlari.tema })
      .from(firmalar)
      .leftJoin(firmaAyarlari, eq(firmaAyarlari.firmaId, firmalar.id))
      .where(eq(firmalar.id, istek.firmaId))
      .limit(1);
    if (f) {
      firmaAdi = f.ad;
      anaRenk = f.tema?.anaRenk;
      logo = f.tema?.logoUrl ?? f.logo;
    }
  }

  const veri = { urun: env().PRODUCT_NAME, firma: firmaAdi, ...istek.veri };
  const [kayit] = await tx
    .insert(epostaKuyrugu)
    .values({
      firmaId: istek.firmaId,
      alici: istek.alici,
      konu: sablonDoldur(konu, veri, false),
      sablon: istek.sablon,
      html: epostaCercevesi({ icerik: sablonDoldur(govde, veri), firmaAdi, anaRenk, logoUrl: logo }),
      ekler: istek.ekler ?? null,
    })
    .returning({ id: epostaKuyrugu.id });
  return kayit!.id;
}

/**
 * Kuyruktaki bekleyen e-postaları gönderir (cron: /api/cron/eposta, her dakika).
 * Hata durumunda üstel geri çekilme ile 5 kez dener.
 */
export async function kuyruguIsle(limit = 50): Promise<{ gonderilen: number; hatali: number }> {
  // Kayıtları atomik olarak "gonderiliyor" durumuna alarak sahiplen (çoklu işçi güvenli)
  const bekleyenler = await sistemIslemi(async (tx) => {
    // Çöken bir işçinin bıraktığı kayıtları geri al
    await tx
      .update(epostaKuyrugu)
      .set({ durum: "beklemede" })
      .where(and(eq(epostaKuyrugu.durum, "gonderiliyor"), lte(epostaKuyrugu.sonrakiDeneme, sql`now() - interval '10 minutes'`)));
    const secilen = tx
      .select({ id: epostaKuyrugu.id })
      .from(epostaKuyrugu)
      .where(and(eq(epostaKuyrugu.durum, "beklemede"), lte(epostaKuyrugu.sonrakiDeneme, sql`now()`)))
      .orderBy(asc(epostaKuyrugu.createdAt))
      .limit(limit)
      .for("update", { skipLocked: true });
    const alinan = await tx
      .update(epostaKuyrugu)
      .set({ durum: "gonderiliyor", sonrakiDeneme: sql`now()` })
      .where(inArray(epostaKuyrugu.id, secilen))
      .returning();
    if (alinan.length === 0) return [];
    const firmaIdleri = [...new Set(alinan.map((k) => k.firmaId).filter((x): x is string => !!x))];
    const ayarlar = firmaIdleri.length
      ? await tx
          .select({ firmaId: firmaAyarlari.firmaId, smtp: firmaAyarlari.smtp })
          .from(firmaAyarlari)
          .where(inArray(firmaAyarlari.firmaId, firmaIdleri))
      : [];
    const smtpHarita = new Map(ayarlar.map((a) => [a.firmaId, a.smtp]));
    return alinan.map((k) => ({ k, smtp: k.firmaId ? (smtpHarita.get(k.firmaId) ?? null) : null }));
  });

  let gonderilen = 0;
  let hatali = 0;
  for (const { k, smtp } of bekleyenler) {
    try {
      const tasiyici = smtp ? firmaSmtp(smtp) : sistemSmtp();
      const gonderen = smtp ? `"${smtp.gonderenAd}" <${smtp.gonderenEposta}>` : env().SMTP_FROM;
      await tasiyici.sendMail({
        from: gonderen,
        to: k.alici,
        subject: k.konu,
        html: k.html,
        attachments: (k.ekler ?? []).map((e) => ({
          filename: e.ad,
          content: Buffer.from(e.base64, "base64"),
          contentType: e.tur,
        })),
      });
      await sistemIslemi((tx) =>
        tx
          .update(epostaKuyrugu)
          .set({ durum: "gonderildi", gonderildiAt: new Date(), hata: null, ekler: null })
          .where(eq(epostaKuyrugu.id, k.id)),
      );
      gonderilen++;
    } catch (e) {
      hatali++;
      const deneme = k.denemeSayisi + 1;
      await sistemIslemi((tx) =>
        tx
          .update(epostaKuyrugu)
          .set({
            denemeSayisi: deneme,
            durum: deneme >= 5 ? "hata" : "beklemede",
            hata: e instanceof Error ? e.message.slice(0, 500) : "Bilinmeyen hata",
            sonrakiDeneme: new Date(Date.now() + 2 ** deneme * 60_000),
          })
          .where(eq(epostaKuyrugu.id, k.id)),
      );
    }
  }
  return { gonderilen, hatali };
}

/** Firmanın SMTP ayarlarını test eder (Ayarlar → E-posta → "Test gönder") */
export async function smtpTest(s: FirmaSmtp, alici: string): Promise<void> {
  const t = firmaSmtp(s);
  await t.verify();
  await t.sendMail({
    from: `"${s.gonderenAd}" <${s.gonderenEposta}>`,
    to: alici,
    subject: "SMTP test e-postası",
    text: "SMTP ayarlarınız doğru çalışıyor.",
  });
}

/** Kuyruğa yazıp hemen göndermeyi dener (kritik akışlar: şifre sıfırlama gibi) */
export async function hemenGonder(istek: EpostaIstegi): Promise<void> {
  await sistemIslemi((tx) => epostaKuyrugaEkle(tx, istek));
  await kuyruguIsle(5).catch(() => undefined);
}

/**
 * Ayrı bir cron servisi olmayan ortamlarda (ör. Render Free) kuyruğu, yanıt gönderildikten
 * sonra arka planda işler. SMTP tanımlı değilse hiçbir şey yapmaz.
 */
export function kuyruguArkadaIsle(): void {
  if (!env().SMTP_USER) return;
  const is = () => kuyruguIsle(10).then(() => undefined, () => undefined);
  try {
    after(is);
  } catch {
    void is();
  }
}
