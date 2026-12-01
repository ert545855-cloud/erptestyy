"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { urunler } from "@/db/schema";
import { islem, KullaniciHatasi } from "@/lib/islem";
import { aktifSlug, islemIzni, kiraciGetir, kiraciOku } from "@/modules/kiraci/baglam";
import { kimlikCoz, kimlikSakla, type Vt } from "@/modules/eticaret/cekirdek";
import { kategoriOzellikleri, listelemeGonder, listelemeSemasi, magazaVeKanal } from "@/modules/eticaret/listeleme-servis";
import type { KategoriOzelligi, Secenek } from "@/modules/eticaret/listeleme";
import { asistanAcik, urunIcerigiOner } from "@/modules/asistan/servis";

async function hazirla() {
  const k = await kiraciGetir(await aktifSlug());
  islemIzni(k, "stok", "duzenle");
  const vt: Vt = (fn) => kiraciOku(k, fn);
  return { k, vt };
}

type Sonuc<T> = { ok: true; veri: T } | { ok: false; mesaj: string };
async function sar<T>(fn: () => Promise<T>): Promise<Sonuc<T>> {
  const s = await islem(fn);
  return s.ok ? { ok: true, veri: s.veri as T } : { ok: false, mesaj: s.mesaj ?? "İşlem başarısız." };
}

export async function kategoriAraEylemi(magazaId: string, aranan: string): Promise<Sonuc<Secenek[]>> {
  return sar(async () => {
    const { vt } = await hazirla();
    const q = z.string().trim().max(80).parse(aranan);
    if (q.length < 2) return [];
    const { m, kanal } = await magazaVeKanal(vt, z.string().uuid().parse(magazaId));
    return kanal.listeleme.kategoriAra(kimlikCoz(m), q);
  });
}

export async function markaAraEylemi(magazaId: string, aranan: string): Promise<Sonuc<Secenek[]>> {
  return sar(async () => {
    const { vt } = await hazirla();
    const q = z.string().trim().max(80).parse(aranan);
    if (q.length < 2) return [];
    const { m, kanal } = await magazaVeKanal(vt, z.string().uuid().parse(magazaId));
    if (!kanal.listeleme.markaAra) return [];
    const r = await kanal.listeleme.markaAra(kimlikCoz(m), q);
    await kimlikSakla(vt, m).catch(() => undefined);
    return r;
  });
}

export async function ozelliklerEylemi(magazaId: string, kategoriId: string): Promise<Sonuc<KategoriOzelligi[]>> {
  return sar(async () => {
    const { vt } = await hazirla();
    return kategoriOzellikleri(vt, z.string().uuid().parse(magazaId), z.string().min(1).max(40).parse(kategoriId));
  });
}

export async function icerikOnerEylemi(
  urunId: string,
  g: { pazaryeri: string; kategori: string; marka?: string; ozellikler: { id: string; ad: string; zorunlu: boolean; secenekler?: string[] }[] },
): Promise<Sonuc<{ baslik: string; aciklama: string; ozellikler: Record<string, string> }>> {
  return sar(async () => {
    const { k, vt } = await hazirla();
    if (!asistanAcik()) throw new KullaniciHatasi("Yapay zekâ bu sunucuda henüz açılmadı.");
    const [u] = await vt((tx) =>
      tx
        .select({ ad: urunler.ad, aciklama: urunler.aciklama, gorsel: urunler.gorselUrl })
        .from(urunler)
        .where(and(eq(urunler.id, z.string().uuid().parse(urunId)), isNull(urunler.deletedAt))),
    );
    if (!u) throw new KullaniciHatasi("Ürün bulunamadı.");
    return urunIcerigiOner(vt, k.firma.id, {
      ad: u.ad,
      aciklama: u.aciklama,
      gorselUrl: u.gorsel,
      marka: g.marka,
      kategori: String(g.kategori).slice(0, 300),
      pazaryeri: String(g.pazaryeri).slice(0, 40),
      ozellikler: g.ozellikler.slice(0, 60).map((o) => ({ id: String(o.id), ad: String(o.ad).slice(0, 100), zorunlu: !!o.zorunlu, secenekler: o.secenekler?.slice(0, 120).map(String) })),
    });
  });
}

export async function listelemeGonderEylemi(urunId: string, form: unknown): Promise<Sonuc<string>> {
  return sar(async () => {
    const { k, vt } = await hazirla();
    const f = listelemeSemasi.safeParse(form);
    if (!f.success) throw new KullaniciHatasi(f.error.issues[0]?.message ?? "Form eksik.");
    await listelemeGonder(vt, k.firma.id, z.string().uuid().parse(urunId), f.data);
    revalidatePath("/f/[firma]/urunler/[id]/pazaryeri", "page");
    return "Ürün pazaryerine gönderildi. Onay durumu birkaç dakika içinde bu sayfada görünür.";
  });
}
