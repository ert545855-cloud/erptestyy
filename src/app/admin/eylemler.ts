"use server";

import { cookies } from "next/headers";
import { env } from "@/lib/env";
import { firmaAdresi } from "@/lib/adresler";
import { formVerisi, islem, type IslemSonucu } from "@/lib/islem";
import {
  denemeUzat,
  firmaDurumDegistir,
  goruntulemeBaslat,
  paketAta,
  paketGuncelle,
  paketSemasi,
  talepGuncelle,
} from "@/modules/admin/servis";
import { superAdminGerekli } from "./yetki";

export async function firmaDurumEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const durum = String(fd.get("durum")) as "aktif" | "askida" | "salt_okunur";
    if (!["aktif", "askida", "salt_okunur"].includes(durum)) throw new Error("Geçersiz durum");
    await firmaDurumDegistir(a.id, String(fd.get("id")), durum, String(fd.get("sebep") ?? "") || null);
  }, "Firma durumu güncellendi");
}

export async function denemeUzatEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    await denemeUzat(a.id, String(fd.get("id")), Number(fd.get("gun")));
  }, "Deneme süresi uzatıldı");
}

export async function paketAtaEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    await paketAta(a.id, String(fd.get("id")), String(fd.get("paketId")));
  }, "Paket değiştirildi");
}

/** Görüntüleme modu: kayıt + 1 saatlik çerez; firma paneline salt okunur girilir */
export async function goruntulemeEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu<{ yonlendir: string }>> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const firmaId = String(fd.get("id"));
    const slug = await goruntulemeBaslat(a.id, firmaId, String(fd.get("sebep") ?? ""), a.ip);
    const e = env();
    const kok = e.ROOT_DOMAIN.split(":")[0]!;
    const yerel = kok === "localhost";
    (await cookies()).set("erp_admin_goruntuleme", firmaId, {
      httpOnly: true,
      secure: e.APP_URL.startsWith("https"),
      sameSite: "lax",
      maxAge: 3600,
      path: "/",
      ...(e.TENANT_MODE === "subdomain" && !yerel ? { domain: `.${kok}` } : {}),
    });
    return { yonlendir: firmaAdresi(slug) };
  });
}

export async function paketGuncelleEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    await paketGuncelle(a.id, paketSemasi.parse(formVerisi(fd)));
  }, "Paket güncellendi");
}

export async function talepEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    await talepGuncelle(a.id, String(fd.get("id")), fd.get("durum") === "iptal" ? "iptal" : "tamamlandi");
  }, "Talep güncellendi");
}
