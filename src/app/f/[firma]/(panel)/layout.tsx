import type { Metadata } from "next";
import { KANAL_KODLARI } from "@/modules/eticaret/kodlar";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, count, eq, isNull, or } from "drizzle-orm";
import { bildirimler } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar } from "@/modules/kiraci/baglam";
import { PanelMenu, type MenuOgesi } from "@/components/panel-menu";
import { adminAdresi } from "@/lib/adresler";
import { superAdminMi } from "@/lib/super-admin";
import { temaCss } from "@/lib/tema";
import { tarihYazi } from "@/lib/tarih";

type P = { params: Promise<{ firma: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { firma } = await params;
  return { title: { default: "Panel", template: `%s · ${firma}` } };
}

export default async function PanelYerlesimi({ children, params }: P & { children: React.ReactNode }) {
  const { firma } = await params;
  const k = await kiraciGetir(firma);

  // Akış: kayıt → paket seçimi ve ödeme → kurulum sihirbazı (modül seçimi) → panel
  const tamYol = (await headers()).get("x-pathname") ?? "/";
  const yol = k.taban && tamYol.startsWith(k.taban) ? tamYol.slice(k.taban.length) || "/" : tamYol;
  if (k.odemeBekliyor && !yol.startsWith("/abonelik") && !k.adminGoruntuleme) redirect(`${k.taban}/abonelik`);
  if (!k.odemeBekliyor && !k.kurulumTamam && !k.adminGoruntuleme) redirect(`${k.taban}/kurulum`);

  const okunmamis = await kiraciOku(k, async (tx) => {
    const [r] = await tx
      .select({ n: count() })
      .from(bildirimler)
      .where(and(isNull(bildirimler.okunduAt), or(isNull(bildirimler.kullaniciId), eq(bildirimler.kullaniciId, k.kullanici.id))));
    return r?.n ?? 0;
  });

  const ogeler: MenuOgesi[] = [{ etiket: "Ana sayfa", yol: "/", ikon: "panel" }];
  if (izinVar(k, "satis", "olustur") && izinVar(k, "stok")) ogeler.push({ etiket: "Hızlı satış", yol: "/pos", ikon: "pos" });
  if (izinVar(k, "stok")) {
    ogeler.push({ etiket: "Ürünler", yol: "/urunler", ikon: "urunler" });
    ogeler.push({ etiket: "Stok hareketleri", yol: "/stok", ikon: "stok" });
  }
  if (izinVar(k, "cari")) ogeler.push({ etiket: "Cariler", yol: "/cariler", ikon: "cariler" });
  if (izinVar(k, "satis")) {
    ogeler.push({ etiket: "Mağazam", yol: "/magaza", ikon: "eticaret" });
    ogeler.push({ etiket: "Satış belgeleri", yol: "/belgeler/satis", ikon: "satis" });
    ogeler.push({ etiket: "Alış belgeleri", yol: "/belgeler/alis", ikon: "alis" });
  }
  if (izinVar(k, "ariza")) {
    ogeler.push({ etiket: "Arıza ve iş emirleri", yol: "/ariza", ikon: "ariza" });
    ogeler.push({ etiket: "Bakım planları", yol: "/ariza/bakim", ikon: "bakim" });
  }
  if (izinVar(k, "kasa")) ogeler.push({ etiket: "Kasa ve banka", yol: "/kasa", ikon: "kasa" });
  if (izinVar(k, "raporlar")) {
    ogeler.push({ etiket: "Raporlar", yol: "/raporlar", ikon: "raporlar" });
    ogeler.push({ etiket: "Analiz", yol: "/analiz", ikon: "analiz" });
  }
  if (k.aktifEklentiler.has("asistan")) ogeler.push({ etiket: "Asistan", yol: "/asistan", ikon: "asistan" });
  if (k.aktifEklentiler.has("bildirimler")) ogeler.push({ etiket: "Bildirimler", yol: "/bildirimler", ikon: "bildirimler", rozet: okunmamis });
  if (izinVar(k,"satis")) ogeler.push({etiket:"Sipariş masası",yol:"/siparis-masasi",ikon:"satis"});
  const kanalVar = KANAL_KODLARI.some((x) => k.aktifEklentiler.has(x));
  if (kanalVar && izinVar(k, "satis")) ogeler.push({ etiket: "Sipariş hazırlama", yol: "/hazirlik", ikon: "hazirlik" });
  if (izinVar(k, "eklentiler") && kanalVar) ogeler.push({ etiket: "E-ticaret", yol: "/eklentiler/kanal", ikon: "eticaret" });
  if (izinVar(k, "eklentiler") && k.aktifEklentiler.has("site_izleme")) ogeler.push({ etiket: "Web siteleri", yol: "/eklentiler/site-izleme", ikon: "web" });
  if (izinVar(k, "eklentiler")) ogeler.push({ etiket: "Eklentiler", yol: "/eklentiler", ikon: "eklentiler" });
  if (izinVar(k, "ayarlar") || izinVar(k, "kullanicilar")) ogeler.push({ etiket: "Ayarlar", yol: "/ayarlar", ikon: "ayarlar" });
  if (izinVar(k, "abonelik")) ogeler.push({ etiket: "Abonelik", yol: "/abonelik", ikon: "abonelik" });
  if (superAdminMi({ eposta: k.kullanici.eposta, superAdmin: k.kullanici.superAdmin })) ogeler.push({ etiket: "Süper admin", yol: adminAdresi(), ikon: "admin", mutlak: true });
  // Ödeme yapılana kadar yalnız abonelik
  if (k.odemeBekliyor) ogeler.splice(0, ogeler.length, ...ogeler.filter((o) => o.ikon === "abonelik" || o.ikon === "admin"));

  let bant: React.ReactNode = null;
  if (k.odemeBekliyor) {
    bant = (
      <div className="border-b bg-primary/10 px-4 py-2 text-center text-sm">
        Hoş geldiniz! Sistemi kullanmaya başlamak için paketinizi seçip ödemeyi tamamlayın; ardından kullanacağınız özellikleri seçeceksiniz.
      </div>
    );
  } else if (k.adminGoruntuleme) {
    bant = <div className="bg-warning px-4 py-2 text-center text-sm font-medium text-black">Destek görüntüleme modu — salt okunur, tüm erişimler kayıt altında.</div>;
  } else if (k.saltOkunur) {
    bant = (
      <div className="bg-destructive px-4 py-2 text-center text-sm text-destructive-foreground">
        Hesabınız salt okunur modda. Verilerinizi görüntüleyebilir ve dışa aktarabilirsiniz.{" "}
        {izinVar(k, "abonelik") && <Link href={`${k.taban}/abonelik`} className="underline">Ödemeyi tamamlayın</Link>}
      </div>
    );
  } else if (k.abonelik?.durum === "deneme" && k.abonelik.denemeBitis) {
    const kalan = Math.ceil((k.abonelik.denemeBitis.getTime() - Date.now()) / 86_400_000);
    bant = (
      <div className="border-b bg-primary/5 px-4 py-2 text-center text-sm">
        Deneme süreniz {tarihYazi(k.abonelik.denemeBitis)} tarihinde bitiyor ({kalan} gün).{" "}
        {izinVar(k, "abonelik") && <Link href={`${k.taban}/abonelik`} className="font-medium text-primary underline">Paket seçin</Link>}
      </div>
    );
  } else if (k.abonelik?.durum === "gecikmede") {
    bant = (
      <div className="bg-warning/90 px-4 py-2 text-center text-sm text-black">
        Son ödemeniz alınamadı. {k.abonelik.ekSureBitis && `${tarihYazi(k.abonelik.ekSureBitis)} tarihine kadar kart bilgilerinizi güncelleyin.`}
      </div>
    );
  }

  const hizli: { etiket: string; yol: string }[] = [];
  if (izinVar(k, "ariza", "olustur")) hizli.push({ etiket: "Yeni arıza kaydı", yol: "/ariza/yeni" });
  if (izinVar(k, "satis", "olustur")) {
    hizli.push({ etiket: "Yeni satış faturası", yol: "/belgeler/yeni?yon=satis&tur=fatura" });
    hizli.push({ etiket: "Yeni alış faturası", yol: "/belgeler/yeni?yon=alis&tur=fatura" });
  }
  if (izinVar(k, "stok", "olustur")) hizli.push({ etiket: "Yeni ürün", yol: "/urunler/yeni" });
  if (izinVar(k, "cari", "olustur")) hizli.push({ etiket: "Yeni cari", yol: "/cariler/yeni" });
  if (k.odemeBekliyor || k.saltOkunur) hizli.length = 0;

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: temaCss(k.tema) }} />
      <PanelMenu
        ogeler={ogeler}
        taban={k.taban}
        firmaAdi={k.firma.ad}
        logoUrl={k.tema.logoUrl ?? k.firma.logoUrl}
        tercihAnahtari={`dukian-favoriler:${k.firma.id}:${k.kullanici.id}`}
        kullaniciAdi={k.kullanici.ad}
        rol={k.rol.ad}
        ustBant={bant}
        cam={k.tema.gorunum === "cam"}
        hizliIslemler={hizli}
      >
        {children}
      </PanelMenu>
    </>
  );
}
