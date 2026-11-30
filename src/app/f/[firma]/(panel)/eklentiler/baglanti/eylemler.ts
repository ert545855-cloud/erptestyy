"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { kiraciIslemi } from "@/db";
import { entegrasyonHesaplari } from "@/db/schema";
import { islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { kiraciIslemiYap, type Kiraci } from "@/modules/kiraci/baglam";
import { hesapGetir, hesapHatasi, hesapKaydet, kimlikCoz, type Vt } from "@/modules/baglanti/servis";
import { servisHaritasi } from "@/modules/baglanti/servisler";
import type { KimlikDegerleri } from "@/modules/baglanti/tanim";
import { hemenGonder } from "@/modules/mesaj/servis";
import { bekleyenleriAktar, gecmisiKuyrugaEkle, yenidenDene } from "@/modules/muhasebe/servis";

async function hazirla(turHam: FormDataEntryValue | null, eylem: "goruntule" | "duzenle") {
  const servis = servisHaritasi.get(String(turHam ?? ""));
  if (!servis) throw new KullaniciHatasi("Bilinmeyen servis.");
  const { k, h } = await kiraciIslemiYap("eklentiler", eylem, async (tx, k: Kiraci) => {
    if (!k.aktifEklentiler.has(servis.eklenti)) throw new KullaniciHatasi(`Önce Eklentiler sayfasından ${servis.ad} eklentisini açın.`);
    return { k, h: await hesapGetir(tx, servis.tur) };
  });
  const vt: Vt = (fn) => kiraciIslemi(k.db, fn);
  return { servis, k, h, vt };
}

const sonuc = (s: IslemSonucu) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj });

export async function baglantiKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const { servis, k, h } = await hazirla(fd.get("tur"), "duzenle");
    let eski: KimlikDegerleri = {};
    try {
      eski = h ? kimlikCoz(h) : {};
    } catch {
      // Okunamayan eski kayıt: formdaki değerlerle baştan kurulur
    }
    const ham: Record<string, string> = {};
    for (const a of servis.alanlar) {
      const yeni = String(fd.get(a.ad) ?? "").trim();
      ham[a.ad] = yeni || (a.acik ? "" : (eski[a.ad] ?? ""));
    }
    const kimlik = servis.kimlikSemasi.parse(ham);
    const test = await servis.baglantiTesti(kimlik);
    await kiraciIslemiYap("eklentiler", "duzenle", (tx) =>
      hesapKaydet(tx, { firmaId: k.firma.id, kullaniciId: k.kullanici.id, tur: servis.tur, kimlik, ayarlar: test.ayarlar }, h),
    );
    revalidatePath("/f/[firma]/eklentiler/baglanti/[tur]", "page");
    return `${servis.ad} bağlandı · ${test.bilgi}`;
  }).then(sonuc);
}

export async function baglantiIslemEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const tur = z.enum(["test", "kapat", "ac"]).parse(fd.get("islem"));
    const { servis, h, vt } = await hazirla(fd.get("tur"), tur === "test" ? "goruntule" : "duzenle");
    if (!h) throw new KullaniciHatasi("Önce bağlantıyı kurun.");
    if (tur === "test") {
      try {
        const t = await servis.baglantiTesti(kimlikCoz(h));
        await hesapHatasi(vt, h.id, null);
        return `Bağlantı çalışıyor · ${t.bilgi}`;
      } catch (e) {
        await hesapHatasi(vt, h.id, (e as Error).message);
        throw e;
      }
    }
    await vt((tx) => tx.update(entegrasyonHesaplari).set({ aktif: tur === "ac" }).where(eq(entegrasyonHesaplari.id, h.id)));
    revalidatePath("/f/[firma]/eklentiler/baglanti/[tur]", "page");
    return tur === "ac" ? "Bağlantı açıldı" : "Bağlantı durduruldu; mesaj/belge gönderilmeyecek";
  }).then(sonuc);
}

/** Bağlantıyı denemek için tek bir mesaj (SMS / WhatsApp) */
export async function testMesajiEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const tur = String(fd.get("tur"));
    const kanal = tur === "netgsm" ? "sms" : tur === "whatsapp" ? "whatsapp" : null;
    if (!kanal) throw new KullaniciHatasi("Bu servis mesaj göndermez.");
    const { k, vt } = await hazirla(tur, "duzenle");
    const g = z
      .object({ telefon: z.string().trim().min(10, "Telefon girin"), metin: z.string().trim().min(2, "Mesaj yazın").max(900) })
      .parse({ telefon: fd.get("telefon"), metin: fd.get("metin") });
    await hemenGonder(vt, { firmaId: k.firma.id, kanal, alici: g.telefon, metin: g.metin, kaynak: "manuel", kullaniciId: k.kullanici.id });
    revalidatePath("/f/[firma]/eklentiler/baglanti/[tur]", "page");
    return "Mesaj gönderildi.";
  }).then(sonuc);
}

/* ------------------------------ Paraşüt aktarımı ------------------------------ */

const aralikSemasi = z.object({
  baslangic: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Başlangıç tarihi seçin"),
  bitis: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Bitiş tarihi seçin"),
});

/** Seçilen aralıktaki onaylı faturaları Paraşüt kuyruğuna ekler ve ilk partiyi hemen gönderir */
export async function parasutGecmisEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const a = aralikSemasi.parse({ baslangic: fd.get("baslangic"), bitis: fd.get("bitis") });
    const { k, vt } = await hazirla("parasut", "duzenle");
    const n = await vt((tx) => gecmisiKuyrugaEkle(tx, k.firma.id, a.baslangic, a.bitis));
    const r = n > 0 ? await bekleyenleriAktar(vt, 15) : { aktarilan: 0, hatali: 0 };
    revalidatePath("/f/[firma]/eklentiler/baglanti/[tur]", "page");
    if (n === 0) return "Bu aralıkta aktarılmamış onaylı fatura yok.";
    return `${n} fatura kuyruğa alındı; ${r.aktarilan} tanesi hemen aktarıldı${r.hatali ? `, ${r.hatali} hata` : ""}. Kalanlar birkaç dakika içinde gider.`;
  }).then(sonuc);
}

export async function parasutYenidenEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const { vt } = await hazirla("parasut", "duzenle");
    const id = z.string().uuid().optional().parse((fd.get("id") as string | null) || undefined);
    await vt((tx) => yenidenDene(tx, id));
    const r = await bekleyenleriAktar(vt, 15);
    revalidatePath("/f/[firma]/eklentiler/baglanti/[tur]", "page");
    return `${r.aktarilan} fatura aktarıldı${r.hatali ? `, ${r.hatali} yine hata verdi` : ""}.`;
  }).then(sonuc);
}
