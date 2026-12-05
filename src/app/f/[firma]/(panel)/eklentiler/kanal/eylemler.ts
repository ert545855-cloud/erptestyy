"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { kiraciIslemi } from "@/db";
import { eticaretMagazalari } from "@/db/schema";
import { islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { kiraciIslemiYap, type Kiraci } from "@/modules/kiraci/baglam";
import {
  hakedisleriAl,
  swipeupYayinlaToplu,
  hataliSiparisiSifirla,
  tahminleriYenile,
  hataYaz,
  kimlikCoz,
  kimlikSakla,
  magazaAyarSemasi,
  magazaGetir,
  magazaKaydet,
  siparisleriAl,
  stokGonder,
  urunleriIceAktar,
  type Vt,
} from "@/modules/eticaret/cekirdek";
import { kanalHaritasi } from "@/modules/eticaret/kanallar";
import type { Kimlik } from "@/modules/eticaret/kanal";

/** İzin kontrolü + eklentinin açık olması; uzun ağ işleri için kiracı çalıştırıcısı döndürür */
async function hazirla(platformHam: FormDataEntryValue | null, eylem: "goruntule" | "duzenle") {
  const kanal = kanalHaritasi.get(String(platformHam ?? ""));
  if (!kanal) throw new KullaniciHatasi("Bilinmeyen satış kanalı.");
  const { k, m } = await kiraciIslemiYap("eklentiler", eylem, async (tx, k: Kiraci) => {
    if (!k.aktifEklentiler.has(kanal.platform)) throw new KullaniciHatasi(`Önce Eklentiler sayfasından ${kanal.ad} eklentisini açın.`);
    return { k, m: await magazaGetir(tx, kanal.platform) };
  });
  const vt: Vt = (fn) => kiraciIslemi(k.db, fn);
  return { kanal, k, m, vt };
}

export async function trendyolOnizle() {
  return islem(async () => {
    const { kanal,m } = await hazirla("trendyol","duzenle");
    if (!m) throw new KullaniciHatasi("Önce Trendyol bağlantısını kurun.");
    for await (const sayfa of kanal.urunSayfalari(kimlikCoz(m),m.ayarlar)) {
      if (sayfa.length) return sayfa.slice(0,20).map(({ad,sku,stok,fiyatKurus})=>({ad,sku,stok,fiyatKurus}));
    }
    return [];
  });
}

export async function kanalKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const { kanal, k, m } = await hazirla(fd.get("platform"), "duzenle");
    const g = magazaAyarSemasi.parse({
      ad: fd.get("ad"),
      depoId: fd.get("depoId") ?? "",
      stokGonder: fd.get("stokGonder") === "on",
      fiyatGonder: kanal.fiyatGonderir && fd.get("fiyatGonder") === "on",
      siparisAl: fd.get("siparisAl") === "on",
      siparisBelgeTuru: fd.get("siparisBelgeTuru") ?? "siparis",
    });
    // Boş bırakılan alanlarda kayıtlı değer korunur (gizli anahtarlar formda gösterilmez)
    let eski: Kimlik = {};
    try {
      eski = m ? kimlikCoz(m) : {};
    } catch {
      // Okunamayan eski kayıt: formdaki değerlerle baştan kurulur
    }
    const ham: Record<string, string> = {};
    for (const a of kanal.kimlikAlanlari) {
      const yeni = String(fd.get(a.ad) ?? "").trim();
      ham[a.ad] = yeni || (a.acik ? "" : (eski[a.ad] ?? ""));
    }
    const yeniKimlik = kanal.kimlikSemasi.parse(ham);
    const kimlik = kanal.kimlikBirlestir ? kanal.kimlikBirlestir(yeniKimlik, eski) : yeniKimlik;
    // Kaydetmeden önce bağlantıyı dene: yanlış anahtar kaydedilmesin
    const test = await kanal.baglantiTesti(kimlik, m?.ayarlar ?? {});
    await kiraciIslemiYap("eklentiler", "duzenle", (tx) =>
      magazaKaydet(tx, { firmaId: k.firma.id, kullaniciId: k.kullanici.id, platform: kanal.platform, siteUrl: kanal.siteAdresi(kimlik), kimlik, ayarlar: test.ayarlar ?? {}, g }, m),
    );
    return `${kanal.ad} bağlantısı kuruldu · ${test.bilgi}`;
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

export async function kanalIslemEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const islemTuru = z.enum(["test", "urun_aktar", "stok_gonder", "siparis_al", "gecmis_al", "kapat", "ac", "yeniden_dene", "hakedis_al", "yayinla"]).parse(fd.get("islem"));
    const { kanal, m, vt } = await hazirla(fd.get("platform"), islemTuru === "test" ? "goruntule" : "duzenle");
    if (!m) throw new KullaniciHatasi("Önce bağlantıyı kurun.");
    try {
      switch (islemTuru) {
        case "test": {
          const t = await kanal.baglantiTesti(kimlikCoz(m), m.ayarlar);
          await hataYaz(vt, m.id, null);
          return `Bağlantı çalışıyor · ${t.bilgi}`;
        }
        case "urun_aktar": {
          const r = await urunleriIceAktar(vt, m, kanal, fd.get("acilisStogu") === "on");
          return `${r.toplam} ürün incelendi: ${r.eklenen} yeni ürün açıldı, ${r.eslesen} ürün eşleşti.`;
        }
        case "stok_gonder": {
          if (!m.stokGonder && !m.fiyatGonder) throw new KullaniciHatasi("Ayarlarda stok ya da fiyat gönderimi kapalı.");
          const kopya = { ...m, sonStokSenkron: null };
          const r = await stokGonder(vt, kopya, kanal).finally(() => kimlikSakla(vt, kopya).catch(() => undefined));
          return r.gonderilen ? `${r.gonderilen} ürün ${kanal.ad}'da güncellendi.` : `${kanal.ad} zaten güncel.`;
        }
        case "siparis_al":
        case "gecmis_al": {
          const r = await siparisleriAl(vt, m, kanal, islemTuru === "gecmis_al" ? { gecmisGun: Math.min(90, Math.max(1, Number(fd.get("gun")) || 30)) } : {});
          return `${r.alinan} yeni sipariş alındı${r.hatali ? `, ${r.hatali} sipariş aktarılamadı` : ""}.`;
        }
        case "yayinla": {
          if (kanal.platform !== "swipeup") throw new KullaniciHatasi("Bu işlem yalnız SwipeUp Store içindir.");
          const r = await swipeupYayinlaToplu(vt, m);
          if (r.yayinlanan === 0 && r.hatali === 0) return "Yayınlanacak yeni ürün yok (fotoğraflı ve satış fiyatı olan ürünler yayınlanır).";
          return `${r.yayinlanan} ürün SwipeUp'ta yayınlandı${r.hatali ? `, ${r.hatali} ürün yayınlanamadı (${r.sonHata})` : ""}${r.kalan ? `; ${r.kalan} ürün için tekrar basın` : ""}.`;
        }
        case "hakedis_al": {
          if (!kanal.hakedisler) throw new KullaniciHatasi(`${kanal.ad} hakediş kaydı vermiyor; kesintiler ayarlardan tahmin edilir.`);
          const r = await hakedisleriAl(vt, m, kanal, 60);
          return `${r.guncellenen} siparişin gerçek komisyon ve hakedişi işlendi.`;
        }
        case "yeniden_dene": {
          const id = z.string().uuid().parse(fd.get("siparisId"));
          await vt((tx) => hataliSiparisiSifirla(tx, id));
          const r = await siparisleriAl(vt, m, kanal, { gecmisGun: 90 });
          return `Yeniden denendi: ${r.alinan} sipariş alındı.`;
        }
        case "kapat":
        case "ac": {
          await vt((tx) => tx.update(eticaretMagazalari).set({ aktif: islemTuru === "ac" }).where(eq(eticaretMagazalari.id, m.id)));
          return islemTuru === "ac" ? "Senkron açıldı" : "Senkron durduruldu";
        }
      }
    } catch (e) {
      if (islemTuru !== "kapat" && islemTuru !== "ac") await hataYaz(vt, m.id, (e as Error).message).catch(() => undefined);
      throw e;
    } finally {
      await kimlikSakla(vt, m).catch(() => undefined);
    }
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

const kesintiSemasi = z.object({
  komisyonYuzde: z.coerce.number({ error: "Sayı girin" }).min(0, "Negatif olamaz").max(100, "En fazla %100"),
  kargo: z.coerce.number({ error: "Sayı girin" }).min(0, "Negatif olamaz").max(100_000),
  hizmet: z.coerce.number({ error: "Sayı girin" }).min(0, "Negatif olamaz").max(100_000),
  hakedisGun: z.coerce.number({ error: "Sayı girin" }).int("Tam gün girin").min(0).max(120),
});

/** Kanalın kesinti varsayımları: kanal gerçek kayıt vermediğinde net kâr ve nakit akışı bunlardan tahmin edilir */
export async function kanalKesintiEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const { m } = await hazirla(fd.get("platform"), "duzenle");
    if (!m) throw new KullaniciHatasi("Önce bağlantıyı kurun.");
    const g = kesintiSemasi.parse({
      komisyonYuzde: String(fd.get("komisyonYuzde") ?? "").replace(",", "."),
      kargo: String(fd.get("kargo") ?? "").replace(",", "."),
      hizmet: String(fd.get("hizmet") ?? "").replace(",", "."),
      hakedisGun: fd.get("hakedisGun"),
    });
    const kesinti = { komisyonYuzde: g.komisyonYuzde, kargoKurus: Math.round(g.kargo * 100), hizmetKurus: Math.round(g.hizmet * 100), hakedisGun: g.hakedisGun };
    const n = await kiraciIslemiYap("eklentiler", "duzenle", async (tx) => {
      const [yeni] = await tx
        .update(eticaretMagazalari)
        .set({ ayarlar: { ...m.ayarlar, kesinti } })
        .where(eq(eticaretMagazalari.id, m.id))
        .returning();
      return tahminleriYenile(tx, yeni!);
    });
    return `Kesinti ayarları kaydedildi; ${n} siparişin tahmini yeniden hesaplandı.`;
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}
