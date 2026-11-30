"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { kiraciIslemi } from "@/db";
import { odemeLinkleri } from "@/db/schema";
import { env } from "@/lib/env";
import { hesapGetir, kimlikCoz } from "@/modules/baglanti/servis";
import { odemeFormuBaslat } from "@/modules/baglanti/servisler/iyzico";
import { cepTelefonu } from "@/modules/baglanti/tanim";
import { odemeLinkiBul } from "./veri";

/** "Kartla öde": iyzico ödeme formunu başlatıp müşteriyi iyzico'nun güvenli sayfasına yönlendirir */
export async function odemeBaslatEylemi(_: { hata?: string } | null, fd: FormData): Promise<{ hata?: string }> {
  const anahtar = String(fd.get("anahtar") ?? "");
  const v = await odemeLinkiBul(anahtar);
  if (!v || v.l.durum !== "bekliyor" || v.l.sonGecerlilik < new Date() || v.firma.durum !== "aktif") return { hata: "Bu ödeme bağlantısı artık geçerli değil." };
  const vt = <T,>(fn: Parameters<typeof kiraciIslemi<T>>[1]) => kiraciIslemi<T>({ firmaId: v.firma.id, kullaniciId: null }, fn);
  const hesap = await vt((tx) => hesapGetir(tx, "iyzico"));
  if (!hesap?.aktif) return { hata: "Firma online ödeme almıyor; lütfen firmayla iletişime geçin." };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]!.trim() || "85.34.78.112";
  const parcalar = v.cari.unvan.trim().split(/\s+/);
  const soyad = parcalar.length > 1 ? parcalar.pop()! : "-";
  const tel = cepTelefonu(v.cari.telefon);
  let sayfa: string;
  try {
    const r = await odemeFormuBaslat(kimlikCoz(hesap), {
      sepetId: v.l.id,
      tutarKurus: v.l.tutarKurus,
      aciklama: v.l.aciklama ?? `${v.firma.ad} ödemesi`,
      donusUrl: `${env().APP_URL.replace(/\/$/, "")}/api/odeme/donus?l=${encodeURIComponent(anahtar)}`,
      alici: {
        id: v.cari.id,
        ad: parcalar.join(" ") || v.cari.unvan,
        soyad,
        eposta: v.cari.eposta || "musteri@ornek.com",
        telefon: tel ? `+90${tel}` : "+905000000000",
        // Kimlik numarası bilinmiyorsa iyzico'nun kabul ettiği varsayılan
        kimlikNo: v.cari.tcKimlikNo || "11111111111",
        il: v.cari.il || "İstanbul",
        adres: v.cari.adres || v.cari.il || "Türkiye",
        ip,
      },
    });
    await vt((tx) => tx.update(odemeLinkleri).set({ saglayiciToken: r.token }).where(eq(odemeLinkleri.id, v.l.id)));
    sayfa = r.sayfa;
  } catch (e) {
    return { hata: (e as Error).message.startsWith("iyzico") ? "Ödeme sayfası açılamadı, lütfen biraz sonra tekrar deneyin." : "Ödeme başlatılamadı." };
  }
  redirect(sayfa);
}
