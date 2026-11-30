"use server";

import { eq } from "drizzle-orm";
import { firmaAyarlari } from "@/db/schema";
import { formVerisi, islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { env } from "@/lib/env";
import { kiraciIslemiYap } from "@/modules/kiraci/baglam";
import { smtpTest } from "@/modules/eposta/servis";
import type { SablonKodu } from "@/modules/eposta/sablonlar";
import {
  davetSemasi,
  eklentiAyarlari,
  eklentiDurumu,
  firmaBilgiSemasi,
  firmaBilgisiGuncelle,
  hesapKapatmaTalebi,
  kullaniciDavetEt,
  rolKaydet,
  rolSemasi,
  sablonKaydet,
  sablonSifirla,
  smtpKaldir,
  smtpKaydet,
  smtpSemasi,
  temaKaydet,
  temaSemasi,
  uyeGuncelle,
  webhookEkle,
  webhookSemasi,
  webhookSil,
} from "@/modules/ayarlar/servis";

export async function firmaBilgiEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = firmaBilgiSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("ayarlar", "duzenle", (tx, k) => firmaBilgisiGuncelle(tx, k, g));
  }, "Firma bilgileri kaydedildi");
}

export async function temaEylemi(girdi: unknown): Promise<IslemSonucu> {
  return islem(async () => {
    const t = temaSemasi.parse(girdi);
    await kiraciIslemiYap("ayarlar", "duzenle", (tx, k) => temaKaydet(tx, k, t));
  }, "Tema kaydedildi");
}

export async function davetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = davetSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("kullanicilar", "olustur", (tx, k) =>
      kullaniciDavetEt(tx, k, g, (token) => `${env().APP_URL}/davet/${token}`),
    );
  }, "Davet e-postası gönderildi");
}

export async function uyeGuncelleEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = String(fd.get("id"));
    const rolId = fd.get("rolId");
    const aktif = fd.get("aktif");
    await kiraciIslemiYap("kullanicilar", "duzenle", (tx, k) =>
      uyeGuncelle(tx, k, id, {
        ...(rolId ? { rolId: String(rolId) } : {}),
        ...(aktif !== null ? { aktif: aktif === "true" } : {}),
      }),
    );
  }, "Güncellendi");
}

export async function rolEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = rolSemasi.parse({ id: fd.get("id"), ad: fd.get("ad"), aciklama: fd.get("aciklama"), izinler: fd.getAll("izin").map(String) });
    await kiraciIslemiYap("kullanicilar", "duzenle", (tx, k) => rolKaydet(tx, k, g));
  }, "Rol kaydedildi");
}

export async function smtpEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    if (fd.get("islem") === "kaldir") {
      await kiraciIslemiYap("ayarlar", "duzenle", (tx, k) => smtpKaldir(tx, k));
      return;
    }
    const g = smtpSemasi.parse(formVerisi(fd));
    const smtp = await kiraciIslemiYap("ayarlar", "duzenle", (tx, k) => smtpKaydet(tx, k, g));
    if (fd.get("islem") === "test") {
      try {
        await smtpTest(smtp, g.gonderenEposta);
      } catch (e) {
        throw new KullaniciHatasi(`Ayarlar kaydedildi ancak test başarısız: ${(e as Error).message}`);
      }
    }
  }, "SMTP ayarları kaydedildi");
}

export async function smtpTestEylemi(): Promise<IslemSonucu> {
  return islem(async () => {
    const s = await kiraciIslemiYap("ayarlar", "goruntule", async (tx, k) => {
      const [a] = await tx.select({ smtp: firmaAyarlari.smtp }).from(firmaAyarlari).where(eq(firmaAyarlari.firmaId, k.firma.id));
      return a?.smtp ?? null;
    });
    if (!s) throw new KullaniciHatasi("SMTP tanımlı değil");
    await smtpTest(s, s.gonderenEposta);
  }, "Test e-postası gönderildi");
}

export async function sablonEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const kod = String(fd.get("kod")) as SablonKodu;
    if (fd.get("islem") === "sifirla") {
      await kiraciIslemiYap("ayarlar", "duzenle", (tx) => sablonSifirla(tx, kod));
      return;
    }
    await kiraciIslemiYap("ayarlar", "duzenle", (tx, k) => sablonKaydet(tx, k, kod, String(fd.get("konu") ?? ""), String(fd.get("govde") ?? "")));
  }, "Şablon kaydedildi");
}

export async function eklentiDurumEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const kod = String(fd.get("kod"));
    const aktif = fd.get("aktif") === "true";
    await kiraciIslemiYap("eklentiler", "duzenle", (tx, k) => eklentiDurumu(tx, k, kod, aktif));
  });
}

export async function eklentiAyarEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const kod = String(fd.get("kod"));
    await kiraciIslemiYap("eklentiler", "duzenle", (tx, k) => eklentiAyarlari(tx, k, kod, formVerisi(fd)));
  }, "Eklenti ayarları kaydedildi");
}

export async function webhookEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu<{ gizli?: string }>> {
  return islem(async () => {
    if (fd.get("islem") === "sil") {
      const id = String(fd.get("id"));
      await kiraciIslemiYap("eklentiler", "duzenle", (tx) => webhookSil(tx, id));
      return {};
    }
    const g = webhookSemasi.parse({ url: fd.get("url"), olaylar: fd.getAll("olay").map(String) });
    const gizli = await kiraciIslemiYap("eklentiler", "duzenle", (tx, k) => webhookEkle(tx, k, g));
    return { gizli };
  }, "Kaydedildi");
}

export async function hesapKapatmaEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    if (fd.get("onay") !== "KAPAT") throw new KullaniciHatasi('Onay için kutuya "KAPAT" yazın');
    await kiraciIslemiYap("abonelik", "duzenle", (tx, k) => hesapKapatmaTalebi(tx, k, String(fd.get("aciklama") ?? "") || null));
  }, "Hesap kapatma talebiniz alındı. Verilerinizi dışa aktarmayı unutmayın.");
}
