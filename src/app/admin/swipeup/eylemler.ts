"use server";

import { z } from "zod";
import { islem, type IslemSonucu } from "@/lib/islem";
import { swipeup, SwipeUpHatasi } from "@/modules/swipeup/istemci";
import { superAdminGerekli } from "../yetki";

const kimlik = z.string().trim().min(1).max(64).regex(/^[\w-]+$/, "Geçersiz kimlik");

/** Kullanıcıya uyarı, askıya alma, kalıcı yasak ya da yasağı kaldırma */
export async function suKullaniciEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const g = z
      .object({
        id: kimlik,
        islem: z.enum(["uyar", "askiya", "yasakla", "kaldir"]),
        metin: z.string().trim().max(300).optional(),
        gun: z.coerce.number().int().min(1).max(365).optional(),
      })
      .parse({ id: fd.get("id"), islem: fd.get("islem"), metin: fd.get("metin") || undefined, gun: fd.get("gun") || undefined });
    const k = a.eposta;
    if (g.islem === "uyar") {
      if (!g.metin) throw new SwipeUpHatasi("Uyarı metni boş olamaz.");
      await swipeup(`users/${g.id}/warn`, { method: "POST", govde: { text: g.metin }, kullanici: k });
      return "Uyarı gönderildi";
    }
    if (g.islem === "kaldir") {
      await swipeup(`users/${g.id}/unban`, { method: "POST", govde: { note: g.metin ?? "ERP" }, kullanici: k });
      return "Yasak kaldırıldı";
    }
    await swipeup(`users/${g.id}/ban`, {
      method: "POST",
      govde: { reason: g.metin || undefined, days: g.islem === "askiya" ? (g.gun ?? 7) : undefined },
      kullanici: k,
    });
    return g.islem === "askiya" ? `${g.gun ?? 7} gün askıya alındı` : "Kalıcı olarak yasaklandı";
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

/** Şikayeti sonuçlandır: yoksay, uyar, içeriği sil, askıya al, yasakla */
export async function suSikayetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const g = z
      .object({
        id: kimlik,
        action: z.enum(["dismiss", "warn", "delete", "suspend", "ban"]),
        note: z.string().trim().max(500).optional(),
        days: z.coerce.number().int().min(1).max(365).optional(),
      })
      .parse({ id: fd.get("id"), action: fd.get("action"), note: fd.get("note") || undefined, days: fd.get("days") || undefined });
    await swipeup(`reports/${g.id}`, { method: "POST", govde: g, kullanici: a.eposta });
  }, "Şikayet sonuçlandırıldı");
}

const KITLELER = ["all", "online", "plus", "free", "verified", "new7", "inactive"] as const;

/** Uygulama içi bildirim (duyuru) gönder */
export async function suDuyuruEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const g = z
      .object({
        title: z.string().trim().max(60).optional(),
        text: z.string().trim().min(1, "Bildirim metni boş olamaz").max(300, "En fazla 300 karakter"),
        audience: z.enum(KITLELER),
      })
      .parse({ title: fd.get("title") || undefined, text: fd.get("text"), audience: fd.get("audience") });
    await swipeup("announcements", { method: "POST", govde: g, kullanici: a.eposta });
  }, "Bildirim gönderildi");
}

/** Bakım modunu aç / kapat */
export async function suBakimEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const on = fd.get("on") === "1";
    const message = String(fd.get("message") ?? "").trim().slice(0, 300) || undefined;
    await swipeup("maintenance", { method: "PUT", govde: { on, message, notify: fd.get("notify") === "1" }, kullanici: a.eposta });
    return on ? "Bakım modu açıldı: uygulama kullanıcılara kapalı" : "Bakım modu kapatıldı";
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}
