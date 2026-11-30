import "server-only";
import { env } from "@/lib/env";

/**
 * SwipeUp yönetim API'si istemcisi (ERP köprüsü).
 * SwipeUp sunucusundaki /api/kopru/... uçları, X-Kopru-Anahtari başlığıyla panel API'sine erişim verir.
 * Anahtar yalnız sunucu ortam değişkeninde (SWIPEUP_KOPRU_ANAHTARI) durur; tarayıcıya hiç gönderilmez.
 * SwipeUp verisi bellekte tutulduğu için tüm işlemler bu API'den yapılır, veritabanına doğrudan yazılmaz.
 */

export class SwipeUpHatasi extends Error {
  constructor(m: string) {
    super(m);
    this.name = "KullaniciHatasi";
  }
}

export function swipeupAcikMi(): boolean {
  return !!env().SWIPEUP_KOPRU_ANAHTARI;
}

export async function swipeup<T = unknown>(
  yol: string,
  { method = "GET", govde, kullanici }: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; govde?: unknown; kullanici?: string } = {},
): Promise<T> {
  const e = env();
  if (!e.SWIPEUP_KOPRU_ANAHTARI) throw new SwipeUpHatasi("SwipeUp bağlantısı kurulmamış (SWIPEUP_KOPRU_ANAHTARI tanımlı değil).");
  let yanit: Response;
  try {
    yanit = await fetch(`${e.SWIPEUP_URL.replace(/\/$/, "")}/api/kopru/${yol.replace(/^\//, "")}`, {
      method,
      headers: {
        "X-Kopru-Anahtari": e.SWIPEUP_KOPRU_ANAHTARI,
        ...(kullanici ? { "X-Kopru-Kullanici": kullanici } : {}),
        ...(govde !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: govde !== undefined ? JSON.stringify(govde) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new SwipeUpHatasi("SwipeUp sunucusuna ulaşılamadı. Uygulama kapalı ya da ağ sorunu olabilir.");
  }
  const metin = await yanit.text();
  let veri: unknown = metin;
  try {
    veri = JSON.parse(metin);
  } catch {
    /* düz metin */
  }
  if (!yanit.ok) {
    const sunucuMesaji = (veri as { error?: string } | null)?.error;
    if (yanit.status === 404 && !sunucuMesaji)
      throw new SwipeUpHatasi("SwipeUp köprüsü yanıt vermiyor: anahtar yanlış, köprü kapalı ya da SwipeUp henüz güncellenmedi.");
    if (yanit.status === 403) throw new SwipeUpHatasi(sunucuMesaji ?? "Bu işlem için ERP köprüsünün yetkisi yok.");
    if (yanit.status === 429) throw new SwipeUpHatasi(sunucuMesaji ?? "Çok fazla istek; biraz sonra tekrar deneyin.");
    throw new SwipeUpHatasi(sunucuMesaji ?? `SwipeUp hata verdi (${yanit.status}).`);
  }
  return veri as T;
}

/* ------------------------------ Yanıt tipleri ------------------------------ */

export type SuOzet = {
  users: number;
  newToday: number;
  new7: number;
  online: number;
  active24: number;
  banned: number;
  messagesToday: number;
  matches: number;
  posts: number;
  stories: number;
  reportsOpen: number;
  appealsOpen: number;
  ordersOpen: number;
  verifyOpen: number;
  flagsOpen: number;
  supportOpen: number;
  payoutsOpen: number;
  plusUsers: number;
  verifiedUsers: number;
  errorsOpen: number;
  maintenance: number;
  income: number;
  expense: number;
  mediaMB: number;
  series: Record<"users" | "messages" | "matches", { day: string; n: number }[]>;
};

export type SuKullanici = {
  id: string;
  username: string;
  name: string;
  avatar?: string | null;
  online?: boolean;
  lastSeen?: number | null;
  createdAt: number;
  verified?: boolean;
  plus?: boolean;
  role?: string | null;
  email?: string | null;
  age?: number;
  city?: string;
  status: "active" | "banned" | "suspended";
  coins: number;
  banReason?: string | null;
  bannedUntil?: number | null;
  posts: number;
  reports: number;
  matches: number;
};

export type SuSikayet = {
  id: string;
  at: number;
  reason: string;
  details?: string;
  status: string;
  fromUser?: { username: string; name: string } | null;
  toUser?: SuKullanici | null;
  content?: { kind: string; text?: string; why?: string; where?: string } | null;
  sameTarget: number;
};

export type SuIslemKaydi = { id: string; admin: string; action: string; target?: string | null; detail?: string; at: number; targetUser?: { username: string } | null };

export type SuBakim = { on: boolean; message?: string; until?: number | null; at?: number };

export type SuKisa = { id: string; username: string; name: string; avatar?: string | null };

export type SuSiparis = {
  id: string;
  code: string;
  title: string;
  kind: "coins" | "plus" | string;
  amount: number;
  coins?: number;
  status: "pending" | "paid" | "approved" | "rejected" | "refunded" | string;
  channel?: "apple" | "google" | null;
  sender?: string;
  test?: boolean;
  at: number;
  closedAt?: number;
  note?: string;
  user: SuKullanici | null;
};

export type SuOdeme = {
  id: string;
  kind?: "store" | string;
  coins?: number;
  amount: number;
  iban?: string;
  name?: string;
  status: "pending" | "paid" | "rejected" | string;
  at: number;
  note?: string;
  user: SuKisa | null;
  refundReview?: number;
};

export type SuDogrulama = {
  id: string;
  status: string;
  at: number;
  selfie?: string;
  poseInfo?: { text?: string };
  note?: string;
  user: (SuKullanici & { photos?: string[]; avatar?: string }) | null;
};

export type SuItiraz = { id: string; text: string; status: string; at: number; note?: string; ban?: { reason?: string; until?: number | null }; user: SuKullanici | null };

export type SuTespit = {
  id: string;
  kind?: string;
  reason: string;
  level?: "high" | "low" | string;
  text?: string;
  status: string;
  at: number;
  user: SuKullanici | null;
  to?: { username: string }[];
  context?: { id: string; text: string; from?: string; flagged?: boolean }[];
  userFlags?: number;
};

export type SuDestekOzet = {
  id: string;
  no: number;
  categoryLabel: string;
  subject: string;
  status: string;
  statusLabel: string;
  at: number;
  lastAt: number;
  last: string;
  lastFrom?: string;
  adminUnread?: boolean;
  user: SuKisa | null;
};

export type SuDestek = SuDestekOzet & { msgs: { id: string; from: "user" | "admin" | string; by?: string; text: string; at: number }[] };
