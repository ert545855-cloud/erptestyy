"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { bayiler } from "@/db/schema";
import { KullaniciHatasi } from "@/lib/islem";
import { tl } from "@/lib/para";
import { bayiOzeti, bayiSiparisVer } from "@/modules/bayi/servis";
import { odemeLinkiOlustur, onlineTahsilatVar } from "@/modules/tahsilat/servis";
import { bildirimGonder } from "@/eklentiler/ortak";
import { bayiBul, bayiVt } from "./veri";

const sepetSemasi = z.object({
  kalemler: z.array(z.object({ urunId: z.string().uuid(), miktar: z.number().positive().max(100_000) })).min(1, "Sepetiniz boş").max(200),
  not: z.string().trim().max(500).optional(),
});

export async function bayiSiparisEylemi(anahtar: string, girdi: unknown): Promise<{ ok: boolean; mesaj: string }> {
  const v = await bayiBul(anahtar);
  if (!v) return { ok: false, mesaj: "Bağlantı geçersiz ya da erişiminiz kapatılmış." };
  const g = sepetSemasi.safeParse(girdi);
  if (!g.success) return { ok: false, mesaj: g.error.issues[0]?.message ?? "Sepet geçersiz" };
  try {
    const r = await bayiVt(v.b, async (tx) => {
      const s = await bayiSiparisVer(tx, v.b, g.data.kalemler, g.data.not ?? null);
      await bildirimGonder(tx, v.b.firmaId, { baslik: `Bayi siparişi: ${v.unvan}`, mesaj: `${s.belgeNo} · ${tl(s.toplamKurus)} — onayınızı bekliyor.`, baglanti: `/belgeler/${s.id}` });
      return s;
    });
    return { ok: true, mesaj: `Siparişiniz alındı (${r.belgeNo}, ${tl(r.toplamKurus)}). ${v.firma.ad} onayladığında hazırlanacak.` };
  } catch (e) {
    return { ok: false, mesaj: e instanceof KullaniciHatasi || (e as Error).name === "KullaniciHatasi" ? (e as Error).message : "Sipariş alınamadı, lütfen tekrar deneyin." };
  }
}

/** Bakiyeyi kartla öde: ödeme bağlantısı açıp ödeme sayfasına yönlendirir */
export async function bayiBakiyeOdeEylemi(fd: FormData) {
  const anahtar = String(fd.get("anahtar") ?? "");
  const v = await bayiBul(anahtar);
  if (!v) redirect(`/bayi/${encodeURIComponent(anahtar)}`);
  const url = await bayiVt(v.b, async (tx) => {
    if (!(await onlineTahsilatVar(tx))) return null;
    const o = await bayiOzeti(tx, v.b);
    if (o.bakiyeKurus < 100) return null;
    return (await odemeLinkiOlustur(tx, { firmaId: v.b.firmaId, kullaniciId: v.b.kullaniciId, cariId: v.b.cariId, tutarKurus: o.bakiyeKurus, aciklama: "Bayi bakiyesi", gun: 3 })).url;
  });
  redirect(url ?? `/bayi/${encodeURIComponent(anahtar)}?s=hesap`);
}

/** Son giriş zamanı (portal açıldığında) */
export async function bayiGirisKaydet(anahtar: string) {
  const v = await bayiBul(anahtar);
  if (!v) return;
  await bayiVt(v.b, (tx) => tx.update(bayiler).set({ sonGiris: new Date() }).where(eq(bayiler.id, v.b.id)));
}
