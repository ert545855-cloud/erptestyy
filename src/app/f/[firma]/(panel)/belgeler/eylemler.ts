"use server";

import { islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { kiraciIslemiYap } from "@/modules/kiraci/baglam";
import { belgeSemasi, posSemasi } from "@/modules/satis/sema";
import { belgeDonustur, belgeIptal, belgeKaydet, belgeOnayla, posKatalogu, posSatis, posUrunAra } from "@/modules/satis/servis";
import { belgeEpostala } from "@/modules/satis/pdf";
import { urunBarkodlaBul } from "@/modules/stok/servis";
import { kiraciIslemi } from "@/db";
import { ebelgeGonder } from "@/modules/ebelge/servis";
import { revalidatePath } from "next/cache";

export async function belgeKaydetEylemi(girdi: unknown): Promise<IslemSonucu<{ id: string }>> {
  return islem(async () => {
    const g = belgeSemasi.parse(girdi);
    const id = await kiraciIslemiYap("satis", g.id ? "duzenle" : "olustur", (tx, k) => belgeKaydet(tx, k, g));
    return { id };
  }, "Belge kaydedildi");
}

export async function belgeOnaylaEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = String(fd.get("id"));
    await kiraciIslemiYap("satis", "olustur", (tx, k, olay) => belgeOnayla(tx, k, id, olay));
  }, "Belge onaylandı");
}

export async function belgeDonusturEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = String(fd.get("id"));
    const hedef = String(fd.get("hedef"));
    if (hedef !== "siparis" && hedef !== "irsaliye" && hedef !== "fatura") throw new KullaniciHatasi("Geçersiz hedef");
    const yeni = await kiraciIslemiYap("satis", "olustur", (tx, k) => belgeDonustur(tx, k, id, hedef));
    return { yonlendir: `${String(fd.get("taban") ?? "")}/belgeler/${yeni}` };
  }, "Yeni belge oluşturuldu");
}

export async function belgeIptalEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = String(fd.get("id"));
    await kiraciIslemiYap("satis", "sil", (tx, k, olay) => belgeIptal(tx, k, id, olay));
  }, "Belge iptal edildi");
}

export async function belgeEpostaEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = String(fd.get("id"));
    const hedef = await kiraciIslemiYap("satis", "goruntule", async (tx, k) => {
      if (!k.aktifEklentiler.has("eposta")) throw new KullaniciHatasi("E-posta eklentisi kapalı");
      if (k.saltOkunur) throw new KullaniciHatasi("Salt okunur modda e-posta gönderilemez");
      return belgeEpostala(tx, k.firma.id, id);
    });
    return { hedef };
  }, "E-posta gönderim kuyruğuna eklendi");
}

/** Onaylı satış faturasını e-Fatura / e-Arşiv olarak GİB'e iletir (Nilvera) */
export async function ebelgeGonderEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = String(fd.get("id"));
    const k = await kiraciIslemiYap("satis", "olustur", async (_tx, k) => {
      if (!k.aktifEklentiler.has("efatura")) throw new KullaniciHatasi("e-Fatura eklentisi kapalı");
      return k;
    });
    const r = await ebelgeGonder((fn) => kiraciIslemi(k.db, fn), { firmaId: k.firma.id, kullaniciId: k.kullanici.id }, id);
    revalidatePath("/f/[firma]/belgeler/[id]", "page");
    return `${r.tur === "efatura" ? "e-Fatura" : "e-Arşiv fatura"} GİB'e iletildi${r.belgeNo ? ` · ${r.belgeNo}` : ""}.`;
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

/* ------------------------------- POS ------------------------------- */

export async function posSatisEylemi(girdi: unknown) {
  return islem(async () => {
    const g = posSemasi.parse(girdi);
    return kiraciIslemiYap("satis", "olustur", (tx, k, olay) => posSatis(tx, k, g, olay));
  }, "Satış tamamlandı");
}

export async function posAraEylemi(q: string) {
  if (!q || q.trim().length < 1) return [];
  return kiraciIslemiYap("satis", "goruntule", async (tx) => {
    const barkodla = await urunBarkodlaBul(tx, q.trim());
    if (barkodla) {
      return [{ ...barkodla, kdvOrani: barkodla.kdvOrani }];
    }
    return posUrunAra(tx, q);
  });
}

/** İnternetsiz satış için ürün kataloğu (yalnız satış yapabilenlere) */
export async function posKatalogEylemi() {
  return kiraciIslemiYap("satis", "olustur", (tx) => posKatalogu(tx));
}
