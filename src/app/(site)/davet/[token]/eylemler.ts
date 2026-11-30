"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { firmaAdresi } from "@/lib/adresler";
import { hataMesaji, type IslemSonucu } from "@/lib/islem";
import { davetKabul } from "@/modules/kayit/davet";
import { KayitHatasi } from "@/modules/kayit/servis";

export async function davetKabulEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu<{ yonlendir: string }>> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || null;
  try {
    const oturum = await auth().api.getSession({ headers: h });
    const token = String(fd.get("token") ?? "");
    const yeni = oturum ? undefined : { ad: String(fd.get("adSoyad") ?? ""), sifre: String(fd.get("sifre") ?? "") };
    if (!oturum && fd.get("kvkk") !== "on") return { ok: false, mesaj: "KVKK metnini onaylayın" };
    const r = await davetKabul({ token, oturumKullanici: oturum ? { id: oturum.user.id, email: oturum.user.email } : null, yeniHesap: yeni, ip });
    if (yeni) await auth().api.signInEmail({ body: { email: r.eposta, password: yeni.sifre }, headers: h });
    return { ok: true, mesaj: "Hoş geldiniz!", veri: { yonlendir: firmaAdresi(r.slug) } };
  } catch (e) {
    if (e instanceof KayitHatasi) return { ok: false, mesaj: e.message, hatalar: e.alan ? { [e.alan]: [e.message] } : undefined };
    return { ok: false, mesaj: hataMesaji(e) };
  }
}
