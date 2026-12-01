import "server-only";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { kasaHareketleri, kasaHesaplari } from "@/db/schema";
import type { Kiraci } from "@/modules/kiraci/baglam";
import { tutarAlani } from "@/modules/stok/sema";
import { isoTarih } from "@/lib/tarih";

export class KasaHatasi extends Error {
  constructor(m: string) {
    super(m);
    this.name = "KasaHatasi";
  }
}
type B = Pick<Kiraci, "firma" | "kullanici">;

const tarihAlani = z.string().transform((v, ctx) => {
  try {
    return isoTarih(v);
  } catch (e) {
    ctx.addIssue({ code: "custom", message: (e as Error).message });
    return z.NEVER;
  }
});

export const kasaHesapSemasi = z.object({
  id: z.string().optional().transform((v) => v || null),
  tip: z.enum(["kasa", "banka", "pos"], { error: "Hesap tipini seçin" }),
  ad: z.string().trim().min(2, "Hesap adı zorunludur").max(100),
  bankaAdi: z.string().trim().max(100).optional().transform((v) => v || null),
  iban: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.replace(/\s/g, "").toUpperCase() : null))
    .refine((v) => v === null || /^TR\d{24}$/.test(v), "IBAN TR ile başlayan 26 karakter olmalı"),
  acilisBakiyesi: tutarAlani("Açılış bakiyesi").optional(),
});

export const kasaHareketSemasi = z.object({
  hesapId: z.string().uuid("Hesap seçin"),
  yon: z.enum(["giris", "cikis"]),
  tutar: tutarAlani("Tutar").refine((v) => v > 0, "Tutar sıfırdan büyük olmalı"),
  tarih: tarihAlani,
  aciklama: z.string().trim().min(2, "Açıklama girin").max(500),
});

export const virmanSemasi = z
  .object({
    kaynakId: z.string().uuid("Kaynak hesap seçin"),
    hedefId: z.string().uuid("Hedef hesap seçin"),
    tutar: tutarAlani("Tutar").refine((v) => v > 0, "Tutar sıfırdan büyük olmalı"),
    tarih: tarihAlani,
    aciklama: z.string().trim().max(500).optional(),
  })
  .refine((v) => v.kaynakId !== v.hedefId, { message: "Hesaplar farklı olmalı", path: ["hedefId"] });

const bakiye = sql<number>`coalesce((select sum(h.tutar_kurus) from erp.kasa_hareketleri h where h.hesap_id = "kasa_hesaplari"."id"), 0)::bigint`;

export async function hesapListesi(tx: Tx) {
  const r = await tx
    .select({
      id: kasaHesaplari.id,
      tip: kasaHesaplari.tip,
      ad: kasaHesaplari.ad,
      bankaAdi: kasaHesaplari.bankaAdi,
      iban: kasaHesaplari.iban,
      bakiyeKurus: bakiye,
    })
    .from(kasaHesaplari)
    .where(and(isNull(kasaHesaplari.deletedAt), eq(kasaHesaplari.aktif, true)))
    .orderBy(asc(kasaHesaplari.tip), asc(kasaHesaplari.ad));
  return r.map((h) => ({ ...h, bakiyeKurus: Number(h.bakiyeKurus) }));
}

export async function hesapKaydet(tx: Tx, k: B, g: z.output<typeof kasaHesapSemasi>) {
  if (g.id) {
    await tx
      .update(kasaHesaplari)
      .set({ tip: g.tip, ad: g.ad, bankaAdi: g.bankaAdi, iban: g.iban })
      .where(and(eq(kasaHesaplari.id, g.id), eq(kasaHesaplari.firmaId, k.firma.id)));
    return g.id;
  }
  const [h] = await tx
    .insert(kasaHesaplari)
    .values({ firmaId: k.firma.id, tip: g.tip, ad: g.ad, bankaAdi: g.bankaAdi, iban: g.iban })
    .returning({ id: kasaHesaplari.id });
  if (g.acilisBakiyesi) {
    await tx.insert(kasaHareketleri).values({
      firmaId: k.firma.id,
      hesapId: h!.id,
      tutarKurus: g.acilisBakiyesi,
      kaynakTip: "acilis",
      aciklama: "Açılış bakiyesi",
      kullaniciId: k.kullanici.id,
    });
  }
  return h!.id;
}

export async function hareketEkle(tx: Tx, k: B, g: z.output<typeof kasaHareketSemasi>) {
  await tx.insert(kasaHareketleri).values({
    firmaId: k.firma.id,
    hesapId: g.hesapId,
    tarih: g.tarih,
    tutarKurus: g.yon === "giris" ? g.tutar : -g.tutar,
    kaynakTip: "manuel",
    aciklama: g.aciklama,
    kullaniciId: k.kullanici.id,
  });
}

export async function virman(tx: Tx, k: B, g: z.output<typeof virmanSemasi>) {
  const id = crypto.randomUUID();
  await tx.insert(kasaHareketleri).values([
    {
      firmaId: k.firma.id,
      hesapId: g.kaynakId,
      tarih: g.tarih,
      tutarKurus: -g.tutar,
      kaynakTip: "transfer",
      kaynakId: id,
      aciklama: g.aciklama ?? "Virman (çıkış)",
      kullaniciId: k.kullanici.id,
    },
    {
      firmaId: k.firma.id,
      hesapId: g.hedefId,
      tarih: g.tarih,
      tutarKurus: g.tutar,
      kaynakTip: "transfer",
      kaynakId: id,
      aciklama: g.aciklama ?? "Virman (giriş)",
      kullaniciId: k.kullanici.id,
    },
  ]);
}

export async function hesapHareketleri(tx: Tx, hesapId: string, limit = 300) {
  return tx
    .select()
    .from(kasaHareketleri)
    .where(eq(kasaHareketleri.hesapId, hesapId))
    .orderBy(desc(kasaHareketleri.tarih), desc(kasaHareketleri.createdAt))
    .limit(limit);
}

/** Gün sonu raporu: her hesap için devir, giriş, çıkış, kapanış */
export async function gunSonu(tx: Tx, tarih: string) {
  const r = await tx
    .select({
      hesapId: kasaHesaplari.id,
      ad: kasaHesaplari.ad,
      tip: kasaHesaplari.tip,
      devir: sql<number>`coalesce(sum(${kasaHareketleri.tutarKurus}) filter (where ${kasaHareketleri.tarih} < ${tarih}), 0)::bigint`,
      giris: sql<number>`coalesce(sum(${kasaHareketleri.tutarKurus}) filter (where ${kasaHareketleri.tarih} = ${tarih} and ${kasaHareketleri.tutarKurus} > 0), 0)::bigint`,
      cikis: sql<number>`coalesce(-sum(${kasaHareketleri.tutarKurus}) filter (where ${kasaHareketleri.tarih} = ${tarih} and ${kasaHareketleri.tutarKurus} < 0), 0)::bigint`,
    })
    .from(kasaHesaplari)
    .leftJoin(kasaHareketleri, eq(kasaHareketleri.hesapId, kasaHesaplari.id))
    .where(isNull(kasaHesaplari.deletedAt))
    .groupBy(kasaHesaplari.id)
    .orderBy(asc(kasaHesaplari.ad));
  const hesaplar = r.map((h) => {
    const devir = Number(h.devir);
    const giris = Number(h.giris);
    const cikis = Number(h.cikis);
    return { ...h, devir, giris, cikis, kapanis: devir + giris - cikis };
  });
  const dokum = await tx
    .select({
      kaynakTip: kasaHareketleri.kaynakTip,
      toplam: sql<number>`sum(${kasaHareketleri.tutarKurus})::bigint`,
      adet: sql<number>`count(*)::int`,
    })
    .from(kasaHareketleri)
    .where(eq(kasaHareketleri.tarih, tarih))
    .groupBy(kasaHareketleri.kaynakTip);
  return { hesaplar, dokum: dokum.map((d) => ({ ...d, toplam: Number(d.toplam) })) };
}
