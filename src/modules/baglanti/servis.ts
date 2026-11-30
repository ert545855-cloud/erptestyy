import "server-only";
import { and, eq } from "drizzle-orm";
import type { Tx } from "@/db";
import { entegrasyonHesaplari, firmaEklentileri } from "@/db/schema";
import { coz, sifrele } from "@/lib/sifreleme";
import { ServisHatasi, type KimlikDegerleri } from "./tanim";

export type Hesap = typeof entegrasyonHesaplari.$inferSelect;
export type Vt = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;

export async function hesapGetir(tx: Tx, tur: string): Promise<Hesap | null> {
  const [h] = await tx.select().from(entegrasyonHesaplari).where(eq(entegrasyonHesaplari.tur, tur)).limit(1);
  return h ?? null;
}

/** Hesap var, açık ve bağlı olduğu eklenti etkin mi? */
export async function kullanilabilirHesap(tx: Tx, tur: string, eklenti: string): Promise<Hesap | null> {
  const [h] = await tx
    .select({ h: entegrasyonHesaplari })
    .from(entegrasyonHesaplari)
    .innerJoin(firmaEklentileri, and(eq(firmaEklentileri.firmaId, entegrasyonHesaplari.firmaId), eq(firmaEklentileri.eklentiKod, eklenti), eq(firmaEklentileri.aktif, true)))
    .where(and(eq(entegrasyonHesaplari.tur, tur), eq(entegrasyonHesaplari.aktif, true)))
    .limit(1);
  return h?.h ?? null;
}

export function kimlikCoz(h: Pick<Hesap, "kimlikSifreli">): KimlikDegerleri {
  try {
    return JSON.parse(coz(h.kimlikSifreli)) as KimlikDegerleri;
  } catch {
    throw new ServisHatasi("Kayıtlı bağlantı bilgileri okunamadı (şifreleme anahtarı değişmiş olabilir). Bilgileri yeniden girip kaydedin.");
  }
}

export async function hesapKaydet(
  tx: Tx,
  p: { firmaId: string; kullaniciId: string; tur: string; kimlik: KimlikDegerleri; ayarlar?: Record<string, unknown> },
  mevcut: Hesap | null,
) {
  const ortak = {
    kimlikSifreli: sifrele(JSON.stringify(p.kimlik)),
    ayarlar: { ...(mevcut?.ayarlar ?? {}), ...(p.ayarlar ?? {}) },
    aktif: true,
    sonHata: null,
    sonHataAt: null,
    kullaniciId: p.kullaniciId,
  };
  if (mevcut) {
    await tx.update(entegrasyonHesaplari).set(ortak).where(eq(entegrasyonHesaplari.id, mevcut.id));
    return mevcut.id;
  }
  const [h] = await tx.insert(entegrasyonHesaplari).values({ ...ortak, firmaId: p.firmaId, tur: p.tur }).returning({ id: entegrasyonHesaplari.id });
  return h!.id;
}

export async function hesapHatasi(vt: Vt, id: string, hata: string | null) {
  await vt((tx) =>
    tx.update(entegrasyonHesaplari).set({ sonHata: hata?.slice(0, 500) ?? null, sonHataAt: hata ? new Date() : null }).where(eq(entegrasyonHesaplari.id, id)),
  );
}

export async function hesapAyarla(tx: Tx, id: string, ayarlar: Record<string, unknown>) {
  const [h] = await tx.select({ a: entegrasyonHesaplari.ayarlar }).from(entegrasyonHesaplari).where(eq(entegrasyonHesaplari.id, id));
  await tx.update(entegrasyonHesaplari).set({ ayarlar: { ...(h?.a ?? {}), ...ayarlar } }).where(eq(entegrasyonHesaplari.id, id));
}
