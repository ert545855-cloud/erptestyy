import { eq } from "drizzle-orm";
import { izlenenSiteler } from "@/db/schema";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import { eskiKontrolleriSil, kontrolEdilecekler, kontrolKaydet, siteKontrolEt } from "@/modules/site-izleme/servis";
import type { EklentiTanimi } from "../tipler";
import { bildirimGonder, yoneticiler } from "../ortak";

const GUN = 86_400_000;

/** Aynı anda en fazla n iş */
async function sinirli<T>(isler: (() => Promise<T>)[], n: number): Promise<T[]> {
  const sonuc: T[] = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, isler.length) }, async () => {
      while (i < isler.length) {
        const j = i++;
        sonuc[j] = await isler[j]!();
      }
    }),
  );
  return sonuc;
}

export const siteIzlemeEklentisi: EklentiTanimi = {
  kod: "site_izleme",
  ad: "Web Sitesi İzleme",
  aciklama: "Web sitelerinizin erişilebilirliğini, yanıt süresini ve SSL sertifikasını 5 dakikada bir kontrol eder.",
  kategori: "diger",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  ayarAlanlari: [
    { ad: "eposta", etiket: "Site çökünce / düzelince yöneticilere e-posta gönder", tip: "onay", varsayilan: true },
    { ad: "sslGun", etiket: "SSL bitişinden kaç gün önce uyar", tip: "sayi", varsayilan: 14 },
  ],
  menu: [{ etiket: "Web siteleri", yol: "/eklentiler/site-izleme" }],

  periyodik: async (b) => {
    const siteler = await b.vt((tx) => kontrolEdilecekler(tx));
    // Her site ~5 dakikada bir: zamanlayıcı gecikirse aynı siteyi üst üste kontrol etme
    const zamani = siteler.filter((s) => !s.sonKontrol || Date.now() - s.sonKontrol.getTime() > 4 * 60_000);
    if (zamani.length === 0) return;
    const sonuclar = await sinirli(zamani.map((s) => () => siteKontrolEt(s.url, s.arananMetin)), 5);
    const sslGun = Math.max(1, Math.min(60, Number(b.ayarlar.sslGun ?? 14) || 14));

    await b.vt(async (tx) => {
      const alicilar = b.ayarlar.eposta === false ? [] : await yoneticiler(tx, b.firmaId);
      const uyar = async (baslik: string, mesaj: string) => {
        await bildirimGonder(tx, b.firmaId, { baslik, mesaj, baglanti: "/eklentiler/site-izleme" });
        for (const a of alicilar) {
          await epostaKuyrugaEkle(tx, {
            firmaId: b.firmaId,
            alici: a.eposta,
            sablon: "entegrasyon_uyari",
            veri: { baslik, mesaj, baglanti: b.adres("/eklentiler/site-izleme") },
          });
        }
      };
      for (let i = 0; i < zamani.length; i++) {
        const s = zamani[i]!;
        const r = sonuclar[i]!;
        const { degisti, yeniDurum } = await kontrolKaydet(tx, b.firmaId, s.id, s.sonDurum, r);
        if (degisti && yeniDurum === "cokmus") await uyar(`🔴 ${s.ad} erişilemiyor`, `${s.url} — ${r.hata ?? "yanıt yok"}.`);
        if (degisti && yeniDurum === "ayakta") {
          const sure = s.durumDegisim ? Math.round((Date.now() - s.durumDegisim.getTime()) / 60_000) : null;
          await uyar(`🟢 ${s.ad} yeniden erişilebilir`, `${s.url} tekrar yanıt veriyor${sure ? ` (yaklaşık ${sure} dakika kesinti)` : ""}.`);
        }
        const ssl = r.sslBitis ?? s.sslBitis;
        if (ssl) {
          const kalan = Math.floor((ssl.getTime() - Date.now()) / GUN);
          const sonUyari = s.sslUyariGonderildi?.getTime() ?? 0;
          if (kalan <= sslGun && Date.now() - sonUyari > 7 * GUN) {
            await uyar(
              kalan < 0 ? `⚠️ ${s.ad} SSL sertifikasının süresi doldu` : `⚠️ ${s.ad} SSL sertifikası ${kalan} gün içinde bitiyor`,
              `${s.url} sertifikası ${ssl.toLocaleDateString("tr-TR")} tarihinde ${kalan < 0 ? "bitti" : "bitiyor"}. Hosting panelinden yenileyin.`,
            );
            await tx.update(izlenenSiteler).set({ sslUyariGonderildi: new Date() }).where(eq(izlenenSiteler.id, s.id));
          }
        }
      }
    });
  },

  gunluk: async (b) => {
    await eskiKontrolleriSil(b.tx);
  },
};
