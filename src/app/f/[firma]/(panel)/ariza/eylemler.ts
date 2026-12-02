"use server";

import { z } from "zod";
import { formVerisi, islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { izinVar, kiraciIslemiYap } from "@/modules/kiraci/baglam";
import {
  arizaSemasi,
  bakimPlanSemasi,
  cozumSemasi,
  durumSemasi,
  ekipmanSemasi,
  kategoriSemasi,
  konumSemasi,
  slaSemasi,
  yorumSemasi,
} from "@/modules/ariza/sema";
import {
  arizaKaydet,
  arizaSil,
  bakimPlanKaydet,
  bakimPlanSil,
  cozumKaydet,
  durumDegistir,
  ekipmanKaydet,
  ekipmanPasifle,
  kategoriKaydet,
  kiraciyaFaturala,
  konumKaydet,
  konumPasifle,
  kontrolIsaretle,
  slaKaydet,
  uzerimeAl,
  yorumEkle,
} from "@/modules/ariza/servis";

type S = IslemSonucu | null;
const taban = (fd: FormData) => String(fd.get("taban") ?? "");
const uuid = (v: FormDataEntryValue | null) => z.string().uuid().parse(v);

export async function arizaKaydetEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = arizaSemasi.parse(formVerisi(fd));
    const id = await kiraciIslemiYap("ariza", g.id ? "duzenle" : "olustur", (tx, k) => arizaKaydet(tx, k, g));
    return { yonlendir: `${taban(fd)}/ariza/${id}` };
  }, "Kaydedildi");
}

export async function durumEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = durumSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("ariza", "duzenle", (tx, k) => durumDegistir(tx, k, g.id, g.durum, g.not));
  });
}

export async function uzerimeAlEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = uuid(fd.get("id"));
    await kiraciIslemiYap("ariza", "duzenle", (tx, k) => uzerimeAl(tx, k, id));
  });
}

export async function yorumEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = yorumSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("ariza", "goruntule", async (tx, k) => {
      if (k.saltOkunur) throw new KullaniciHatasi("Hesabınız salt okunur modda");
      await yorumEkle(tx, k, g.id, g.metin);
    });
  });
}

export async function cozumEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = cozumSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("ariza", "duzenle", (tx, k) => cozumKaydet(tx, k, g));
  }, "Çözüm bilgisi kaydedildi");
}

export async function kontrolEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = uuid(fd.get("id"));
    const sira = z.coerce.number().int().min(0).parse(fd.get("sira"));
    await kiraciIslemiYap("ariza", "duzenle", (tx) => kontrolIsaretle(tx, id, sira, fd.get("tamam") === "1"));
  });
}

export async function faturalaEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = uuid(fd.get("id"));
    const belgeId = await kiraciIslemiYap("ariza", "duzenle", async (tx, k) => {
      if (!izinVar(k, "satis", "olustur")) throw new KullaniciHatasi("Fatura kesmek için Satış ve fatura modülü ve yetkisi gerekir");
      return kiraciyaFaturala(tx, k, id);
    });
    return { yonlendir: `${taban(fd)}/belgeler/${belgeId}` };
  });
}

export async function arizaSilEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = uuid(fd.get("id"));
    await kiraciIslemiYap("ariza", "sil", (tx, k) => arizaSil(tx, k, id));
    return { yonlendir: `${taban(fd)}/ariza` };
  });
}

/* ------------------------------- Tanımlar ------------------------------- */

export async function kategoriEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = kategoriSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("ariza", "duzenle", (tx, k) => kategoriKaydet(tx, k, g));
  }, "Kategori kaydedildi");
}

export async function konumEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = konumSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("ariza", "duzenle", (tx, k) => konumKaydet(tx, k, g));
  }, "Konum kaydedildi");
}

export async function konumSilEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = uuid(fd.get("id"));
    await kiraciIslemiYap("ariza", "duzenle", (tx) => konumPasifle(tx, id));
  });
}

export async function ekipmanEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = ekipmanSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("ariza", "duzenle", (tx, k) => ekipmanKaydet(tx, k, g));
  }, "Ekipman kaydedildi");
}

export async function ekipmanSilEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = uuid(fd.get("id"));
    await kiraciIslemiYap("ariza", "duzenle", (tx) => ekipmanPasifle(tx, id));
  });
}

export async function slaEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = slaSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("ariza", "duzenle", (tx, k) => slaKaydet(tx, k, g));
  }, "Süre hedefleri kaydedildi");
}

/* ----------------------------- Bakım planları ----------------------------- */

export async function bakimPlanEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = bakimPlanSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("ariza", g.id ? "duzenle" : "olustur", (tx, k) => bakimPlanKaydet(tx, k, g));
    return { yonlendir: `${taban(fd)}/ariza/bakim` };
  }, "Bakım planı kaydedildi");
}

export async function bakimPlanSilEylemi(_: S, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = uuid(fd.get("id"));
    await kiraciIslemiYap("ariza", "sil", (tx) => bakimPlanSil(tx, id));
    return { yonlendir: `${taban(fd)}/ariza/bakim` };
  });
}
