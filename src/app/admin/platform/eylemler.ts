"use server";

import { revalidatePath } from "next/cache";
import { islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { hatalilariYenidenDene, kuyruguIsle, sistemSmtpTest } from "@/modules/eposta/servis";
import { platformAyari, platformAyariKaydet, PLATFORM_SEMALARI, type PlatformAnahtari } from "@/modules/platform/ayarlar";
import { hostingerTest } from "@/modules/alan-adi/hostinger";
import { superAdminGerekli } from "../yetki";

const m = (fd: FormData, a: string) => String(fd.get(a) ?? "").trim();

export async function smtpKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  const sonuc = await islem(async () => {
    const a = await superAdminGerekli();
    const eski = await platformAyari("smtp");
    const sifre = m(fd, "sifre") || eski?.sifre;
    if (!sifre) throw new KullaniciHatasi("E-posta kutusunun şifresini girin");
    const g = PLATFORM_SEMALARI.smtp.parse({
      host: m(fd, "host") || "smtp.hostinger.com",
      port: m(fd, "port") || 465,
      guvenli: fd.get("guvenli") === "on",
      kullanici: m(fd, "kullanici"),
      sifre,
      gonderenAd: m(fd, "gonderenAd") || "SwipeVerse",
      gonderenEposta: m(fd, "gonderenEposta") || m(fd, "kullanici"),
    });
    await platformAyariKaydet(a.id, "smtp", g);
    revalidatePath("/admin/platform");
    try {
      await sistemSmtpTest(a.eposta);
    } catch (e) {
      throw new KullaniciHatasi(`Kaydedildi ama bağlantı denemesi başarısız: ${(e as Error).message.slice(0, 200)}`);
    }
    // Bağlantı çalışıyorsa daha önce takılan e-postaları da gönder
    await hatalilariYenidenDene(3);
    await kuyruguIsle(50);
    return a.eposta;
  });
  if (sonuc.ok) sonuc.mesaj = `Kaydedildi. ${sonuc.veri} adresine test e-postası gönderildi; bekleyen e-postalar yeniden denendi.`;
  return sonuc;
}

export async function epostaYenidenDeneEylemi(_: IslemSonucu | null): Promise<IslemSonucu> {
  const sonuc = await islem(async () => {
    await superAdminGerekli();
    const n = await hatalilariYenidenDene(3);
    const r = await kuyruguIsle(50);
    revalidatePath("/admin/platform");
    return { n, ...r };
  });
  if (sonuc.ok && sonuc.veri) sonuc.mesaj = `${sonuc.veri.n} e-posta yeniden kuyruğa alındı: ${sonuc.veri.gonderilen} gönderildi, ${sonuc.veri.hatali} hatalı.`;
  return sonuc;
}

export async function hostingerKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const eski = await platformAyari("hostinger");
    const token = m(fd, "token") || eski?.token;
    if (!token) throw new KullaniciHatasi("Hostinger API anahtarını girin");
    const g = PLATFORM_SEMALARI.hostinger.parse({
      token,
      anaSite: m(fd, "anaSite").toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""),
      alanAdiKarTl: m(fd, "alanAdiKarTl").replace(",", ".") || 0,
    });
    await hostingerTest(g.token, g.anaSite);
    await platformAyariKaydet(a.id, "hostinger", g);
    revalidatePath("/admin/platform");
  }, "Hostinger bağlantısı doğrulandı ve kaydedildi");
}

export async function iyzicoKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const eski = await platformAyari("iyzico");
    const g = PLATFORM_SEMALARI.iyzico.parse({
      apiKey: m(fd, "apiKey") || eski?.apiKey,
      secretKey: m(fd, "secretKey") || eski?.secretKey,
      merchantId: m(fd, "merchantId"),
      canli: fd.get("canli") === "on",
    });
    await platformAyariKaydet(a.id, "iyzico", g);
    revalidatePath("/admin/platform");
  }, "iyzico anahtarları kaydedildi");
}

export async function platformAyariSilEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const k = m(fd, "anahtar");
    if (!(k in PLATFORM_SEMALARI)) throw new KullaniciHatasi("Geçersiz ayar");
    await platformAyariKaydet(a.id, k as PlatformAnahtari, null);
    revalidatePath("/admin/platform");
  }, "Ayar kaldırıldı");
}
