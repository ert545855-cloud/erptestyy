"use server";

import { formVerisi, islem, type IslemSonucu } from "@/lib/islem";
import { kiraciIslemiYap } from "@/modules/kiraci/baglam";
import { hareketEkle, hesapKaydet, kasaHareketSemasi, kasaHesapSemasi, virman, virmanSemasi } from "@/modules/kasa/servis";

export async function hesapKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = kasaHesapSemasi.parse({ ...formVerisi(fd), acilisBakiyesi: fd.get("acilisBakiyesi") || undefined });
    await kiraciIslemiYap("kasa", g.id ? "duzenle" : "olustur", (tx, k) => hesapKaydet(tx, k, g));
  }, "Hesap kaydedildi");
}

export async function kasaHareketEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = kasaHareketSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("kasa", "olustur", (tx, k) => hareketEkle(tx, k, g));
  }, "Hareket kaydedildi");
}

export async function virmanEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = virmanSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("kasa", "olustur", (tx, k) => virman(tx, k, g));
  }, "Virman kaydedildi");
}
