"use server";

import { islem, formVerisi, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { kiraciIslemi } from "@/db";
import { aktifSlug, izinVar, kiraciGetir } from "@/modules/kiraci/baglam";
import { kurulumSemasi, modulleriKaydet } from "@/modules/kurulum/servis";

export async function kurulumTamamlaEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu<{ yonlendir: string }>> {
  return islem(async () => {
    const k = await kiraciGetir(await aktifSlug());
    if (!izinVar(k, "ayarlar", "duzenle")) throw new KullaniciHatasi("Kurulumu firma sahibi ya da yöneticisi tamamlayabilir.");
    if (k.odemeBekliyor) throw new KullaniciHatasi("Önce paket seçip ödemeyi tamamlayın.");
    const g = kurulumSemasi.parse(formVerisi(fd));
    await kiraciIslemi(k.db, (tx) => modulleriKaydet(tx, k, g.moduller, g.arizaKategorileri, true));
    return { yonlendir: `${k.taban}/` };
  }, "Kurulum tamamlandı, paneliniz hazırlanıyor…");
}
