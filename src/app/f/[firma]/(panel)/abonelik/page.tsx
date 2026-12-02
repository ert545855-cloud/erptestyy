import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { abonelikOzeti } from "@/modules/abonelik/servis";
import { MODULLER } from "@/modules/yetki/izinler";
import { env } from "@/lib/env";
import { Kart, KartAdi, KartBaslik, KartIcerik, Rozet, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir, Uyari } from "@/components/ui";
import { OnayliIslem } from "@/components/istemci";
import { tl } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";
import { PaketSecici, KartGuncelleDugmesi } from "./paket-secici";
import { iptalEylemi } from "./eylemler";

export const metadata = { title: "Abonelik" };

const DURUM: Record<string, { ad: string; tur: "basari" | "uyari" | "tehlike" | "gri" | "varsayilan" }> = {
  odeme_bekliyor: { ad: "Ödeme bekleniyor", tur: "uyari" },
  deneme: { ad: "Deneme", tur: "varsayilan" },
  aktif: { ad: "Aktif", tur: "basari" },
  gecikmede: { ad: "Ödeme gecikti", tur: "uyari" },
  salt_okunur: { ad: "Salt okunur", tur: "tehlike" },
  iptal: { ad: "İptal", tur: "gri" },
};

export default async function Abonelik({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{ modul?: string; sonuc?: string; kart?: string }>;
}) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "abonelik");
  const s = await searchParams;
  if (!env().BILLING_ENABLED) {
    return (
      <>
        <SayfaBasligi baslik="Abonelik" />
        <Uyari>Bu kurulumda abonelik sistemi kapalı (BILLING_ENABLED=false). Tüm modüller ve limitler açık.</Uyari>
      </>
    );
  }
  const o = await kiraciOku(k, (tx) => abonelikOzeti(tx));
  const ab = o.abonelik;
  const duzenler = izinVar(k, "abonelik", "duzenle") && !k.adminGoruntuleme;

  return (
    <>
      <SayfaBasligi baslik="Abonelik ve faturalar" />
      {s.modul && (
        <Uyari tur="uyari" className="mb-4">
          &quot;{MODULLER[s.modul as keyof typeof MODULLER] ?? s.modul}&quot; modülü mevcut paketinizde yok. Kullanmak için paketinizi yükseltin.
        </Uyari>
      )}
      {k.odemeBekliyor && (
        <Uyari tur="bilgi" className="mb-4">
          Hesabınız oluşturuldu. Aşağıdan paketinizi seçip ödemeyi tamamlayın; ardından işinize uygun özellikleri seçerek sistemi kuracaksınız.
          {!duzenler && " Ödemeyi firma sahibi yapabilir."}
        </Uyari>
      )}
      {s.sonuc === "basarili" && <Uyari tur="basari" className="mb-4">Ödemeniz alındı, aboneliğiniz aktif. Teşekkürler!</Uyari>}
      {s.sonuc === "hata" && <Uyari tur="hata" className="mb-4">Ödeme tamamlanamadı. Lütfen tekrar deneyin.</Uyari>}
      {s.kart && <Uyari tur="basari" className="mb-4">Kart bilgileriniz güncellendi.</Uyari>}

      {ab && (
        <Kart className="mb-8">
          <KartBaslik>
            <KartAdi className="flex items-center gap-2">
              {ab.paket.ad} <Rozet tur={DURUM[ab.ab.durum]?.tur}>{DURUM[ab.ab.durum]?.ad}</Rozet>
              {ab.ab.iptalAt && <Rozet tur="gri">İptal edildi</Rozet>}
            </KartAdi>
          </KartBaslik>
          <KartIcerik className="grid gap-4 text-sm sm:grid-cols-4">
            <div><p className="text-muted-foreground">Periyot</p><p className="font-medium">{ab.ab.periyot === "yillik" ? "Yıllık" : "Aylık"}</p></div>
            {ab.ab.durum === "deneme" && <div><p className="text-muted-foreground">Deneme bitişi</p><p className="font-medium">{tarihYazi(ab.ab.denemeBitis)}</p></div>}
            {ab.ab.donemBitis && <div><p className="text-muted-foreground">Dönem sonu</p><p className="font-medium">{tarihYazi(ab.ab.donemBitis)}</p></div>}
            {ab.ab.ekSureBitis && <div><p className="text-muted-foreground">Ek süre bitişi</p><p className="font-medium text-warning">{tarihYazi(ab.ab.ekSureBitis)}</p></div>}
            <div><p className="text-muted-foreground">Kullanıcı limiti</p><p className="font-medium">{ab.paket.kullaniciLimiti ?? "Sınırsız"}</p></div>
          </KartIcerik>
          {duzenler && ab.ab.iyzicoAbonelikRef && (
            <KartIcerik className="flex flex-wrap gap-2">
              <KartGuncelleDugmesi />
              {!ab.ab.iptalAt && (
                <OnayliIslem eylem={iptalEylemi} tur="hayalet" onayMetni="Aboneliği iptal etmek istediğinize emin misiniz? Dönem sonuna kadar kullanmaya devam edersiniz; sonra hesap salt okunur olur, veriler silinmez.">
                  Aboneliği iptal et
                </OnayliIslem>
              )}
            </KartIcerik>
          )}
        </Kart>
      )}

      <h2 className="mb-3 text-lg font-semibold">Paketler</h2>
      <PaketSecici
        paketler={o.paketler.map((p) => ({ kod: p.kod, ad: p.ad, aciklama: p.aciklama, aylik: p.aylikFiyatKurus, yillik: p.yillikFiyatKurus, ozellikler: p.ozellikler }))}
        mevcutKod={ab?.paket.kod ?? null}
        aboneMi={!!ab?.ab.iyzicoAbonelikRef && ab.ab.durum !== "iptal"}
        duzenler={duzenler}
      />

      <h2 className="mb-3 mt-10 text-lg font-semibold">Fatura geçmişi</h2>
      <Tablo>
        <TBaslik>
          <TSatir>
            <TB>Tarih</TB>
            <TB>Tutar</TB>
            <TB>Durum</TB>
            <TB>Referans</TB>
          </TSatir>
        </TBaslik>
        <TGovde>
          {o.odemeler.map((x) => (
            <TSatir key={x.id}>
              <TH>{tarihYazi(x.odemeTarihi)}</TH>
              <TH className="tabular-nums">{tl(x.tutarKurus)}</TH>
              <TH><Rozet tur={x.durum === "basarili" ? "basari" : "tehlike"}>{x.durum === "basarili" ? "Ödendi" : "Başarısız"}</Rozet></TH>
              <TH className="font-mono text-xs text-muted-foreground">{x.faturaNo ?? x.iyzicoOdemeRef}</TH>
            </TSatir>
          ))}
          {o.odemeler.length === 0 && (
            <TSatir><TH colSpan={4} className="text-center text-muted-foreground">Henüz ödeme yok</TH></TSatir>
          )}
        </TGovde>
      </Tablo>
    </>
  );
}
