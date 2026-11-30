"use server";

import { revalidatePath } from "next/cache";
import { islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { aktifSlug, islemIzni, kiraciGetir, kiraciOku } from "@/modules/kiraci/baglam";
import { driveBaglantisiniKaldir, yedekAl, type Vt } from "@/modules/yedek/servis";

async function hazirla() {
  const k = await kiraciGetir(await aktifSlug());
  islemIzni(k, "eklentiler", "duzenle");
  if (!k.aktifEklentiler.has("drive_yedek")) throw new KullaniciHatasi("Önce Eklentiler sayfasından Google Drive Yedeği'ni açın.");
  const vt: Vt = (fn) => kiraciOku(k, fn);
  return { k, vt };
}

export async function simdiYedekleEylemi(_: IslemSonucu | null, _fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const { k, vt } = await hazirla();
    const r = await yedekAl(vt, k.firma.id);
    revalidatePath("/f/[firma]/eklentiler/yedek", "page");
    return `${r.dosyaAdi} Drive'a yüklendi (${Math.ceil(r.boyut / 1024)} KB).`;
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

export async function driveKaldirEylemi(_: IslemSonucu | null, _fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const { vt } = await hazirla();
    await driveBaglantisiniKaldir(vt);
    revalidatePath("/f/[firma]/eklentiler/yedek", "page");
  }, "Google Drive bağlantısı kaldırıldı. Drive'daki eski yedekleriniz yerinde duruyor.");
}
