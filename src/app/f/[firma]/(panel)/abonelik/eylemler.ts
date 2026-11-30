"use server";

import { islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { aktifSlug, islemIzni, kiraciGetir } from "@/modules/kiraci/baglam";
import { abonelikIptalEt, kartGuncelle, odemeBaslat, paketDegistir } from "@/modules/abonelik/servis";

async function sahip() {
  const k = await kiraciGetir(await aktifSlug());
  if (k.adminGoruntuleme) throw new KullaniciHatasi("Görüntüleme modunda abonelik değiştirilemez");
  // Abonelik işlemleri salt okunur modda da yapılabilmeli (ödeme yapıp hesabı açmak için)
  if (!k.izinler.has("abonelik:duzenle")) islemIzni(k, "abonelik", "duzenle");
  return k;
}

export async function odemeBaslatEylemi(paket: string, periyot: "aylik" | "yillik"): Promise<IslemSonucu<{ form: string }>> {
  return islem(async () => ({ form: await odemeBaslat(await sahip(), paket, periyot) }));
}

export async function paketDegistirEylemi(paket: string): Promise<IslemSonucu> {
  return islem(async () => paketDegistir(await sahip(), paket), "Paketiniz değiştirildi");
}

export async function kartGuncelleEylemi(): Promise<IslemSonucu<{ form: string }>> {
  return islem(async () => ({ form: await kartGuncelle(await sahip()) }));
}

export async function iptalEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    void fd;
    await abonelikIptalEt(await sahip());
  }, "Aboneliğiniz dönem sonunda sona erecek şekilde iptal edildi");
}
