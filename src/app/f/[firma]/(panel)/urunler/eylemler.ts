"use server";

import { islem, formVerisi, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { kiraciIslemiYap } from "@/modules/kiraci/baglam";
import { depoSemasi, kategoriSemasi, stokHareketSemasi, transferSemasi, urunSemasi } from "@/modules/stok/sema";
import {
  depoKaydet,
  depoTransferiYap,
  kategoriEkle,
  stokHareketiEkle,
  urunKaydet,
  urunSil,
} from "@/modules/stok/servis";
import { baslikPuani, urunleriIceAktar } from "@/modules/stok/ice-aktar";

export async function urunKaydetEylemi(girdi: unknown): Promise<IslemSonucu<{ id: string }>> {
  return islem(async () => {
    const g = urunSemasi.parse(girdi);
    const id = await kiraciIslemiYap("stok", g.id ? "duzenle" : "olustur", (tx, k, olay) => urunKaydet(tx, k, g, olay));
    return { id };
  }, "Ürün kaydedildi");
}

export async function urunSilEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = String(fd.get("id"));
    const taban = String(fd.get("taban") ?? "");
    await kiraciIslemiYap("stok", "sil", (tx, k) => urunSil(tx, k, id));
    return { yonlendir: `${taban}/urunler` };
  }, "Ürün silindi");
}

export async function stokHareketiEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = stokHareketSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("stok", "olustur", (tx, k, olay) => stokHareketiEkle(tx, k, g, olay));
  }, "Stok hareketi kaydedildi");
}

export async function transferEylemi(girdi: unknown): Promise<IslemSonucu> {
  return islem(async () => {
    const g = transferSemasi.parse(girdi);
    await kiraciIslemiYap("stok", "olustur", (tx, k, olay) => depoTransferiYap(tx, k, g, olay));
  }, "Transfer tamamlandı");
}

export async function depoKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = depoSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("stok", g.id ? "duzenle" : "olustur", (tx, k) => depoKaydet(tx, k, g));
  }, "Depo kaydedildi");
}

export async function kategoriEkleEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = kategoriSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("stok", "olustur", (tx, k) => kategoriEkle(tx, k, g.ad, g.ustKategoriId));
  }, "Kategori eklendi");
}

export async function iceAktarEylemi(
  _: IslemSonucu | null,
  fd: FormData,
): Promise<IslemSonucu<{ eklenen: number; guncellenen: number; hatalar: { satir: number; mesaj: string }[] }>> {
  return islem(async () => {
    const dosya = fd.get("dosya");
    if (!(dosya instanceof File) || dosya.size === 0) throw new KullaniciHatasi("Dosya seçin");
    if (dosya.size > 5 * 1024 * 1024) throw new KullaniciHatasi("Dosya en fazla 5 MB olabilir");
    // Excel kütüphanesi ağır: yalnız içe aktarırken yüklenir
    const { excelOku } = await import("@/lib/excel");
    // Üstte başlık/açıklama satırları olabilir: sütun adlarının bulunduğu satır aranır
    const satirlar = await excelOku(await dosya.arrayBuffer(), 5000, baslikPuani);
    return kiraciIslemiYap("stok", "olustur", (tx, k) => urunleriIceAktar(tx, k, satirlar));
  });
}
