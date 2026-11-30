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

/** Jeton / SwipeUp+ tanımla (hediye ya da ödeme karşılığı) */
export async function suTanimlaEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const g = z
      .object({
        id: kimlik,
        coins: z.coerce.number().int().min(-100000).max(100000).default(0),
        plusDays: z.coerce.number().int().min(0).max(3650).default(0),
        kind: z.enum(["gift", "pay"]),
        amount: z.coerce.number().min(0).max(1_000_000).default(0),
        note: z.string().trim().max(200).optional(),
      })
      .parse({
        id: fd.get("id"),
        coins: fd.get("coins") || 0,
        plusDays: fd.get("plusDays") || 0,
        kind: fd.get("kind"),
        amount: fd.get("amount") || 0,
        note: fd.get("note") || undefined,
      });
    if (!g.coins && !g.plusDays) throw new SwipeUpHatasi("Jeton ya da SwipeUp+ günü girin.");
    await swipeup(`users/${g.id}/grant`, { method: "POST", govde: g, kullanici: a.eposta });
  }, "Tanımlandı; kullanıcıya bildirim gitti");
}

/** Havale siparişini onayla / reddet */
export async function suSiparisEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const id = kimlik.parse(fd.get("id"));
    const approve = z.enum(["onayla", "reddet"], { error: "Karar seçilmedi" }).parse(fd.get("karar")) === "onayla";
    await swipeup(`orders/${id}`, { method: "POST", govde: { approve, note: String(fd.get("note") ?? "").slice(0, 300) }, kullanici: a.eposta });
    return approve ? "Sipariş onaylandı, ürün tanımlandı" : "Sipariş reddedildi";
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

/** Kazanç ödeme talebi: ödendi / reddet */
export async function suOdemeEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const id = kimlik.parse(fd.get("id"));
    const paid = z.enum(["odendi", "reddet"], { error: "Karar seçilmedi" }).parse(fd.get("karar")) === "odendi";
    await swipeup(`payouts/${id}`, { method: "POST", govde: { paid, note: String(fd.get("note") ?? "").slice(0, 300) }, kullanici: a.eposta });
    return paid ? "Ödendi olarak işaretlendi" : "Talep reddedildi, tutar bakiyeye döndü";
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

/** Profil doğrulama başvurusu */
export async function suDogrulamaEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const id = kimlik.parse(fd.get("id"));
    const approve = z.enum(["onayla", "reddet"], { error: "Karar seçilmedi" }).parse(fd.get("karar")) === "onayla";
    await swipeup(`verifications/${id}`, { method: "POST", govde: { approve, note: String(fd.get("note") ?? "").slice(0, 200) }, kullanici: a.eposta });
    return approve ? "Profil doğrulandı" : "Başvuru reddedildi";
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

/** Yasak itirazı */
export async function suItirazEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const id = kimlik.parse(fd.get("id"));
    const accept = z.enum(["kabul", "ret"], { error: "Karar seçilmedi" }).parse(fd.get("karar")) === "kabul";
    await swipeup(`appeals/${id}`, { method: "POST", govde: { accept, note: String(fd.get("note") ?? "").slice(0, 500) }, kullanici: a.eposta });
    return accept ? "İtiraz kabul edildi, hesap açıldı" : "İtiraz reddedildi";
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

/** Otomatik moderasyon kaydı */
export async function suTespitEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const g = z
      .object({
        id: kimlik,
        action: z.enum(["dismiss", "warn", "delete", "suspend", "ban"]),
        note: z.string().trim().max(300).optional(),
        days: z.coerce.number().int().min(1).max(365).optional(),
      })
      .parse({ id: fd.get("id"), action: fd.get("action"), note: fd.get("note") || undefined, days: fd.get("days") || undefined });
    await swipeup(`flags/${g.id}`, { method: "POST", govde: g, kullanici: a.eposta });
  }, "Kayıt sonuçlandırıldı");
}

/** Destek talebine cevap / durum */
export async function suDestekEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = await superAdminGerekli();
    const id = kimlik.parse(fd.get("id"));
    const metin = String(fd.get("text") ?? "").trim();
    const islemTuru = z.enum(["cevap", "kapat"]).parse(fd.get("islem"));
    if (islemTuru === "kapat" && !metin) {
      await swipeup(`support/${id}/status`, { method: "POST", govde: { status: "closed" }, kullanici: a.eposta });
      return "Talep kapatıldı";
    }
    if (metin.length < 2) throw new SwipeUpHatasi("Cevap yazın.");
    await swipeup(`support/${id}/reply`, { method: "POST", govde: { text: metin.slice(0, 3000), close: islemTuru === "kapat" }, kullanici: a.eposta });
    return islemTuru === "kapat" ? "Cevaplandı ve kapatıldı" : "Cevap gönderildi";
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}
