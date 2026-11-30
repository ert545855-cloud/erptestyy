"use server";

import { z } from "zod";
import { kiraciIslemi } from "@/db";
import { islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { kiraciIslemiYap, type Kiraci } from "@/modules/kiraci/baglam";
import { anahtarBicimiDogrula } from "@/modules/woocommerce/istemci";
import {
  baglanti,
  baglantiTesti,
  hataliSiparisiSifirla,
  hataYaz,
  magazaGetir,
  magazaKaydet,
  magazaSemasi,
  siparisleriAl,
  stokGonder,
  urunleriIceAktar,
  type Vt,
} from "@/modules/woocommerce/servis";
import { disAdresDogrula } from "@/lib/dis-adres";

/** İzin kontrolü + eklentinin açık olması; uzun ağ işleri için kiracı çalıştırıcısı döndürür */
async function hazirla(eylem: "goruntule" | "duzenle") {
  const { k, m } = await kiraciIslemiYap("eklentiler", eylem, async (tx, k: Kiraci) => {
    if (!k.aktifEklentiler.has("woocommerce")) throw new KullaniciHatasi("Önce Eklentiler sayfasından WooCommerce'i açın.");
    return { k, m: await magazaGetir(tx) };
  });
  const vt: Vt = (fn) => kiraciIslemi(k.db, fn);
  return { k, m, vt };
}

export async function magazaKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const { k, m } = await hazirla("duzenle");
    const g = magazaSemasi.parse({
      ad: fd.get("ad"),
      siteUrl: fd.get("siteUrl"),
      anahtar: fd.get("anahtar") || undefined,
      gizli: fd.get("gizli") || undefined,
      depoId: fd.get("depoId") ?? "",
      stokGonder: fd.get("stokGonder") === "on",
      fiyatGonder: fd.get("fiyatGonder") === "on",
      siparisAl: fd.get("siparisAl") === "on",
      siparisBelgeTuru: fd.get("siparisBelgeTuru") ?? "siparis",
    });
    if (!/^https?:\/\//i.test(g.siteUrl)) g.siteUrl = `https://${g.siteUrl}`;
    await disAdresDogrula(g.siteUrl, { yalnizHttps: true });
    if (g.anahtar || g.gizli || !m) anahtarBicimiDogrula(g.anahtar ?? "", g.gizli ?? "");
    // Kaydetmeden önce bağlantıyı dene: yanlış anahtar kaydedilmesin
    const test = await baglantiTesti(
      g.anahtar && g.gizli ? { siteUrl: g.siteUrl, anahtar: g.anahtar, gizli: g.gizli } : { ...baglanti(m!), siteUrl: g.siteUrl },
    );
    await kiraciIslemiYap("eklentiler", "duzenle", (tx) => magazaKaydet(tx, k.firma.id, k.kullanici.id, g, m));
    return `Bağlantı kuruldu${test.paraBirimi ? ` · para birimi ${test.paraBirimi}` : ""}`;
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

export async function magazaIslemEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const islemTuru = z.enum(["test", "urun_aktar", "stok_gonder", "siparis_al", "gecmis_al", "kapat", "ac", "yeniden_dene"]).parse(fd.get("islem"));
    const { m, vt } = await hazirla(islemTuru === "test" ? "goruntule" : "duzenle");
    if (!m) throw new KullaniciHatasi("Önce mağazayı bağlayın.");
    try {
      switch (islemTuru) {
        case "test": {
          const t = await baglantiTesti(baglanti(m));
          await hataYaz(vt, m.id, null);
          return `Bağlantı çalışıyor${t.paraBirimi ? ` · para birimi ${t.paraBirimi}` : ""}`;
        }
        case "urun_aktar": {
          const r = await urunleriIceAktar(vt, m, fd.get("acilisStogu") === "on");
          return `${r.toplam} ürün incelendi: ${r.eklenen} yeni ürün açıldı, ${r.eslesen} ürün eşleşti${r.atlanan ? `, ${r.atlanan} gruplu/harici ürün atlandı` : ""}.`;
        }
        case "stok_gonder": {
          if (!m.stokGonder && !m.fiyatGonder) throw new KullaniciHatasi("Ayarlarda stok ya da fiyat gönderimi kapalı.");
          const r = await stokGonder(vt, { ...m, sonStokSenkron: null });
          return r.gonderilen ? `${r.gonderilen} ürün mağazada güncellendi.` : "Mağaza zaten güncel.";
        }
        case "siparis_al":
        case "gecmis_al": {
          const r = await siparisleriAl(vt, m, islemTuru === "gecmis_al" ? { gecmisGun: Math.min(90, Math.max(1, Number(fd.get("gun")) || 30)) } : {});
          return `${r.alinan} yeni sipariş alındı${r.hatali ? `, ${r.hatali} sipariş aktarılamadı` : ""}.`;
        }
        case "yeniden_dene": {
          const id = z.string().uuid().parse(fd.get("siparisId"));
          await vt((tx) => hataliSiparisiSifirla(tx, id));
          const r = await siparisleriAl(vt, m, { gecmisGun: 90 });
          return `Yeniden denendi: ${r.alinan} sipariş alındı.`;
        }
        case "kapat":
        case "ac": {
          const { eticaretMagazalari } = await import("@/db/schema");
          const { eq } = await import("drizzle-orm");
          await vt((tx) => tx.update(eticaretMagazalari).set({ aktif: islemTuru === "ac" }).where(eq(eticaretMagazalari.id, m.id)));
          return islemTuru === "ac" ? "Senkron açıldı" : "Senkron durduruldu";
        }
      }
    } catch (e) {
      if (islemTuru !== "kapat" && islemTuru !== "ac") await hataYaz(vt, m.id, (e as Error).message).catch(() => undefined);
      throw e;
    }
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}
