"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { firmaAdresi } from "@/lib/adresler";
import { hataMesaji, zodHatalari, type IslemSonucu } from "@/lib/islem";
import { kayitSemasi } from "@/modules/kayit/sema";
import { altAlanAdiMusait, firmaKur, KayitHatasi } from "@/modules/kayit/servis";
import { altAlanAdiSemasi } from "@/modules/kayit/sema";
import { kuyruguArkadaIsle } from "@/modules/eposta/servis";

export async function altAlanKontrol(ad: string): Promise<{ musait: boolean; mesaj?: string }> {
  const r = altAlanAdiSemasi.safeParse(ad);
  if (!r.success) return { musait: false, mesaj: r.error.issues[0]?.message };
  const musait = await altAlanAdiMusait(r.data);
  return { musait, mesaj: musait ? undefined : "Bu alt alan adı alınmış" };
}

export async function kayitOl(girdi: unknown): Promise<IslemSonucu<{ yonlendir: string }>> {
  const p = kayitSemasi.safeParse(girdi);
  if (!p.success) return { ok: false, mesaj: "Lütfen işaretli alanları düzeltin.", hatalar: zodHatalari(p.error) };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || null;
  try {
    const r = await firmaKur(p.data, { ip });
    // Oturumu aç (nextCookies eklentisi çerezi yanıta yazar)
    await auth().api.signInEmail({ body: { email: p.data.eposta, password: p.data.sifre }, headers: h });
    kuyruguArkadaIsle();
    return { ok: true, mesaj: "Hesabınız hazır! Yönlendiriliyorsunuz…", veri: { yonlendir: firmaAdresi(r.slug) } };
  } catch (e) {
    if (e instanceof KayitHatasi) {
      return { ok: false, mesaj: e.message, hatalar: e.alan ? { [e.alan]: [e.message] } : undefined };
    }
    if (e instanceof z.ZodError) return { ok: false, hatalar: zodHatalari(e) };
    return { ok: false, mesaj: hataMesaji(e) };
  }
}
