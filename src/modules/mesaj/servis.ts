import "server-only";
import { and, asc, desc, eq, lte, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { cariler, firmaEklentileri, mesajlar } from "@/db/schema";
import { KullaniciHatasi } from "@/lib/islem";
import { hesapHatasi, kimlikCoz, kullanilabilirHesap, type Vt } from "@/modules/baglanti/servis";
import { cepTelefonu } from "@/modules/baglanti/tanim";
import { smsGonder } from "@/modules/baglanti/servisler/netgsm";
import { whatsappGonder } from "@/modules/baglanti/servisler/whatsapp";

export type MesajKanali = "sms" | "whatsapp";
const HESAP: Record<MesajKanali, { tur: string; eklenti: string }> = {
  sms: { tur: "netgsm", eklenti: "sms" },
  whatsapp: { tur: "whatsapp", eklenti: "whatsapp" },
};

/** Firmada kullanılabilen mesaj kanalları (tercih sırasıyla: WhatsApp, SMS) */
export async function mesajKanallari(tx: Tx): Promise<MesajKanali[]> {
  const sonuc: MesajKanali[] = [];
  for (const k of ["whatsapp", "sms"] as const) if (await kullanilabilirHesap(tx, HESAP[k].tur, HESAP[k].eklenti)) sonuc.push(k);
  return sonuc;
}

/**
 * Mesajı kuyruğa yazar (transaction içinde güvenli; gönderim işlem bittikten sonra yapılır).
 * kanal "otomatik": WhatsApp bağlıysa WhatsApp, değilse SMS. Kanal yoksa ya da telefon geçersizse null döner.
 */
export async function mesajKuyrugaEkle(
  tx: Tx,
  m: { firmaId: string; kanal: MesajKanali | "otomatik"; alici: string | null | undefined; metin: string; kaynak?: string; cariId?: string | null; kullaniciId?: string | null },
): Promise<string | null> {
  const tel = cepTelefonu(m.alici);
  if (!tel) return null;
  const kanallar = await mesajKanallari(tx);
  const kanal = m.kanal === "otomatik" ? kanallar[0] : kanallar.includes(m.kanal) ? m.kanal : undefined;
  if (!kanal) return null;
  const [r] = await tx
    .insert(mesajlar)
    .values({ firmaId: m.firmaId, kanal, alici: tel, metin: m.metin.slice(0, 1000), kaynak: m.kaynak ?? "manuel", cariId: m.cariId ?? null, kullaniciId: m.kullaniciId ?? null })
    .returning({ id: mesajlar.id });
  return r!.id;
}

/**
 * Bekleyen mesajları gönderir (kanal başına kısa transaction'lar; ağ çağrısı transaction dışında).
 * 5 denemede vazgeçer; hata ilk mesajda hesaba yazılır.
 */
export async function bekleyenleriGonder(vt: Vt, limit = 50): Promise<{ gonderilen: number; hatali: number }> {
  let gonderilen = 0;
  let hatali = 0;
  for (const kanal of ["whatsapp", "sms"] as const) {
    const hesap = await vt((tx) => kullanilabilirHesap(tx, HESAP[kanal].tur, HESAP[kanal].eklenti));
    if (!hesap) continue;
    const k = kimlikCoz(hesap);
    const liste = await vt((tx) =>
      tx
        .select()
        .from(mesajlar)
        .where(and(eq(mesajlar.kanal, kanal), eq(mesajlar.durum, "beklemede"), lte(mesajlar.sonrakiDeneme, sql`now()`)))
        .orderBy(asc(mesajlar.createdAt))
        .limit(limit),
    );
    let sonHata: string | null = null;
    for (const m of liste) {
      try {
        const id = kanal === "sms" ? await smsGonder(k, [{ no: m.alici, msg: m.metin }]) : await whatsappGonder(k, m.alici, m.metin);
        await vt((tx) => tx.update(mesajlar).set({ durum: "gonderildi", saglayiciId: id, gonderildiAt: new Date(), hata: null }).where(eq(mesajlar.id, m.id)));
        gonderilen++;
      } catch (e) {
        hatali++;
        sonHata = (e as Error).message;
        const deneme = m.denemeSayisi + 1;
        await vt((tx) =>
          tx
            .update(mesajlar)
            .set({ denemeSayisi: deneme, durum: deneme >= 5 ? "hata" : "beklemede", hata: sonHata!.slice(0, 500), sonrakiDeneme: new Date(Date.now() + 2 ** deneme * 60_000) })
            .where(eq(mesajlar.id, m.id)),
        );
        // Kimlik/hesap hatası tüm kuyruğu etkiler: bu turda devam etme
        if (/şifre|anahtar|başlık|API erişim|kredisi/i.test(sonHata)) break;
      }
    }
    if (liste.length) await hesapHatasi(vt, hesap.id, sonHata);
  }
  return { gonderilen, hatali };
}

/** Mesajı hemen gönderir (kuyruğa yazar ve kuyruğu işler); sonucu döndürür */
export async function hemenGonder(vt: Vt, m: Parameters<typeof mesajKuyrugaEkle>[1]) {
  const id = await vt((tx) => mesajKuyrugaEkle(tx, m));
  if (!id) throw new KullaniciHatasi(cepTelefonu(m.alici) ? "Bu kanal bağlı değil. Eklentiler sayfasından SMS ya da WhatsApp'ı açıp bağlayın." : "Geçerli bir cep telefonu girin (5XX XXX XX XX).");
  await bekleyenleriGonder(vt, 5);
  const [r] = await vt((tx) => tx.select().from(mesajlar).where(eq(mesajlar.id, id)));
  if (r?.durum !== "gonderildi") throw new KullaniciHatasi(r?.hata ?? "Mesaj gönderilemedi; kuyrukta yeniden denenecek.");
  return r;
}

export async function sonMesajlar(tx: Tx, { cariId, kanal, limit = 50 }: { cariId?: string; kanal?: MesajKanali; limit?: number } = {}) {
  return tx
    .select({ m: mesajlar, cari: cariler.unvan })
    .from(mesajlar)
    .leftJoin(cariler, eq(cariler.id, mesajlar.cariId))
    .where(and(cariId ? eq(mesajlar.cariId, cariId) : sql`true`, kanal ? eq(mesajlar.kanal, kanal) : sql`true`))
    .orderBy(desc(mesajlar.createdAt))
    .limit(limit);
}

/** SMS/WhatsApp eklentilerinden birinde otomatik mesaj ayarı açık mı? (ayar hiç kaydedilmemişse varsayılan) */
export async function otomatikMesajAcik(tx: Tx, anahtar: string, varsayilan: boolean): Promise<boolean> {
  const r = await tx
    .select({ a: firmaEklentileri.ayarlar })
    .from(firmaEklentileri)
    .where(and(sql`${firmaEklentileri.eklentiKod} in ('sms','whatsapp')`, eq(firmaEklentileri.aktif, true)));
  return r.some((x) => {
    const v = (x.a as Record<string, unknown> | null)?.[anahtar];
    return v === undefined ? varsayilan : v === true;
  });
}
