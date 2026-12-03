"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { kiraciIslemi } from "@/db";
import { odemeLinkleri } from "@/db/schema";
import { env } from "@/lib/env";
import { coz, sifrele } from "@/lib/sifreleme";
import { hesapGetir, kimlikCoz } from "@/modules/baglanti/servis";
import { odemeFormuBaslat, odemeSonucu } from "@/modules/baglanti/servisler/iyzico";
import { cepTelefonu } from "@/modules/baglanti/tanim";
import { odemeyiIsle } from "@/modules/tahsilat/servis";
import { odemeLinkiBul } from "./veri";

export async function odemeBaslatEylemi(_: { hata?: string } | null, fd: FormData): Promise<{ hata?: string }> {
  const anahtar = String(fd.get("anahtar") ?? "");
  const v = await odemeLinkiBul(anahtar);
  if (!v || v.firma.durum !== "aktif") return { hata: "Bu ödeme bağlantısı artık geçerli değil." };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0]!.trim();
  const isim = v.cari.unvan.trim().split(/\s+/);
  const soyad = isim.length > 1 ? isim.pop()! : "-";
  const tel = cepTelefonu(v.cari.telefon);
  const kimlik = v.cari.tcKimlikNo || String(fd.get("kimlik") ?? "").trim();
  const il = v.cari.il || String(fd.get("il") ?? "").trim().slice(0, 60);
  if (v.magaza && (!/^\d{11}$/.test(kimlik) || !il || !v.cari.adres || !v.cari.eposta || !v.cari.telefon))
    return { hata: "Teslimat adresi, iletişim ve ödeme bilgilerini kontrol edin." };
  let sonuc: { adres: string } | { hata: string };
  try {
    sonuc = await kiraciIslemi({ firmaId: v.firma.id, kullaniciId: null }, async (tx) => {
      const [link] = await tx.select().from(odemeLinkleri).where(eq(odemeLinkleri.id, v.l.id)).for("update");
      const sonucAdres = `${env().APP_URL.replace(/\/$/, "")}/odeme/${anahtar}`;
      if (link?.durum === "odendi") return { adres: sonucAdres };
      if (!link || link.durum !== "bekliyor" || link.sonGecerlilik < new Date()) return { hata: "Bu bağlantının süresi doldu veya bağlantı iptal edildi." };
      const hesap = await hesapGetir(tx, "iyzico");
      if (!hesap?.aktif) return { hata: "Firma kartla ödeme almıyor." };
      if (link.oturumAdresiSifreli && link.oturumBitis && link.oturumBitis > new Date()) return { adres: coz(link.oturumAdresiSifreli) };
      const bilgiler = kimlikCoz(hesap);
      if (link.saglayiciToken && link.oturumBitis) {
        // Geri dönüş ulaşmamış olsa bile başarılı tahsilat için yeni form açılmaz.
        const onceki = await odemeSonucu(bilgiler, link.saglayiciToken, link.id);
        if (onceki.basarili) {
          if (onceki.sepetId !== link.id || onceki.paraBirimi !== "TRY" || onceki.tutarKurus !== link.tutarKurus)
            return { hata: "Önceki ödemenin doğrulanması gerekiyor." };
          await odemeyiIsle(tx, link.id, onceki.odemeId);
          return { adres: sonucAdres };
        }
      }
      const r = await odemeFormuBaslat(bilgiler, {
        sepetId: link.id, tutarKurus: link.tutarKurus, aciklama: link.aciklama ?? `${v.firma.ad} ödemesi`,
        donusUrl: `${env().APP_URL.replace(/\/$/, "")}/api/odeme/donus?l=${anahtar}`,
        fiziksel: v.magaza, taksit: v.magaza ? [1] : undefined,
        alici: {
          id: v.cari.id, ad: isim.join(" ") || v.cari.unvan, soyad,
          eposta: v.cari.eposta || "musteri@ornek.com", telefon: tel ? `+90${tel}` : v.cari.telefon || "+905000000000",
          kimlikNo: kimlik || "11111111111", il: il || "İstanbul", adres: v.cari.adres || il || "Türkiye",
          ip: ip || "127.0.0.1",
        },
      });
      await tx.update(odemeLinkleri).set({
        saglayiciToken: r.token, oturumAdresiSifreli: sifrele(r.sayfa),
        oturumBitis: new Date(Date.now() + r.gecerlilikSaniye * 1000),
      }).where(eq(odemeLinkleri.id, link.id));
      return { adres: r.sayfa };
    });
  } catch {
    return { hata: "Ödeme oturumu doğrulanamadı. Lütfen biraz sonra yeniden deneyin." };
  }
  if ("hata" in sonuc) return sonuc;
  redirect(sonuc.adres);
}
