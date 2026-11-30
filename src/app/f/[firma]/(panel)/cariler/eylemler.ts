"use server";

import { formVerisi, islem, type IslemSonucu } from "@/lib/islem";
import { kiraciIslemiYap } from "@/modules/kiraci/baglam";
import { cariSemasi, tahsilatSemasi } from "@/modules/cari/sema";
import { cariKaydet, cariSil, tahsilatOdemeKaydet } from "@/modules/cari/servis";

export async function cariKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = cariSemasi.parse(formVerisi(fd));
    const taban = String(fd.get("taban") ?? "");
    const id = await kiraciIslemiYap("cari", g.id ? "duzenle" : "olustur", (tx, k, olay) => cariKaydet(tx, k, g, olay));
    return g.id ? undefined : { yonlendir: `${taban}/cariler/${id}` };
  }, "Cari kaydedildi");
}

export async function cariSilEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = String(fd.get("id"));
    await kiraciIslemiYap("cari", "sil", (tx, k) => cariSil(tx, k, id));
    return { yonlendir: `${String(fd.get("taban") ?? "")}/cariler` };
  }, "Cari silindi");
}

export async function tahsilatEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = tahsilatSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("cari", "olustur", (tx, k, olay) => tahsilatOdemeKaydet(tx, k, g, olay));
  }, "Kaydedildi");
}
