"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { izlenenSiteler } from "@/db/schema";
import { islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { kiraciIslemiYap } from "@/modules/kiraci/baglam";
import { kontrolKaydet, siteAktiflik, siteEkle, siteKontrolEt, siteSemasi, siteSil } from "@/modules/site-izleme/servis";

const kimlik = z.string().uuid();

export async function siteEkleEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = siteSemasi.parse({ ad: fd.get("ad"), url: fd.get("url"), arananMetin: fd.get("arananMetin") || undefined });
    if (!/^https?:\/\//i.test(g.url)) g.url = `https://${g.url}`;
    const id = await kiraciIslemiYap("eklentiler", "duzenle", (tx, k) => {
      if (!k.aktifEklentiler.has("site_izleme")) throw new KullaniciHatasi("Önce Eklentiler sayfasından Web Sitesi İzleme'yi açın.");
      return siteEkle(tx, k.firma.id, g);
    });
    // İlk kontrolü hemen yap: kullanıcı sonucu beklemeden görsün
    await simdiKontrol(id);
  }, "Site eklendi ve kontrol edildi");
}

async function simdiKontrol(id: string) {
  const s = await kiraciIslemiYap("eklentiler", "goruntule", (tx) => tx.select().from(izlenenSiteler).where(eq(izlenenSiteler.id, id)).then((r) => r[0]));
  if (!s) throw new KullaniciHatasi("Site bulunamadı");
  const r = await siteKontrolEt(s.url, s.arananMetin);
  await kiraciIslemiYap("eklentiler", "duzenle", (tx, k) => kontrolKaydet(tx, k.firma.id, s.id, s.sonDurum, r));
  return r;
}

export async function siteIslemEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = kimlik.parse(fd.get("id"));
    const islemTuru = z.enum(["kontrol", "sil", "durdur", "baslat"]).parse(fd.get("islem"));
    if (islemTuru === "kontrol") {
      const r = await simdiKontrol(id);
      return r.basarili ? `Erişilebilir · ${r.kod} · ${r.sureMs} ms` : `Erişilemiyor: ${r.hata}`;
    }
    await kiraciIslemiYap("eklentiler", "duzenle", (tx) =>
      islemTuru === "sil" ? siteSil(tx, id) : siteAktiflik(tx, id, islemTuru === "baslat"),
    );
    return islemTuru === "sil" ? "Site silindi" : islemTuru === "durdur" ? "İzleme durduruldu" : "İzleme başlatıldı";
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}
