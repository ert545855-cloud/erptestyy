import { eq } from "drizzle-orm";
import { epostaSablonlari, firmaAyarlari } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { SISTEM_SABLONLARI } from "@/modules/eposta/sablonlar";
import { Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, SayfaBasligi, Uyari } from "@/components/ui";
import { SablonFormu, SmtpFormu } from "./formlar";

export const metadata = { title: "E-posta ayarları" };

export default async function Eposta({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ayarlar");
  const v = await kiraciOku(k, async (tx) => ({
    smtp: (await tx.select({ smtp: firmaAyarlari.smtp }).from(firmaAyarlari).where(eq(firmaAyarlari.firmaId, k.firma.id)))[0]?.smtp ?? null,
    ozel: await tx.select().from(epostaSablonlari),
  }));
  const duzenler = izinVar(k, "ayarlar", "duzenle") && !k.saltOkunur;
  const sablonlar = Object.entries(SISTEM_SABLONLARI)
    .filter(([kod]) => !["sifre_sifirlama", "odeme_basarisiz", "deneme_bitiyor", "hesap_salt_okunur", "hos_geldin"].includes(kod))
    .map(([kod, s]) => {
      const o = v.ozel.find((x) => x.kod === kod);
      return { kod, ad: s.ad, degiskenler: s.degiskenler, konu: o?.konu ?? s.konu, govde: o?.govde ?? s.govde, ozel: !!o };
    });

  return (
    <>
      <SayfaBasligi baslik="E-posta" aciklama="Müşterilerinize giden e-postalar kendi alan adınızdan çıksın." />
      {!k.aktifEklentiler.has("eposta") && (
        <Uyari tur="uyari" className="mb-4">E-posta eklentisi kapalı. Eklentiler sayfasından açabilirsiniz.</Uyari>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <Kart>
          <KartBaslik>
            <KartAdi>SMTP hesabı</KartAdi>
            <KartAciklama>Boş bırakırsanız sistem e-posta adresi kullanılır. Parola şifrelenerek (AES-256-GCM) saklanır.</KartAciklama>
          </KartBaslik>
          <KartIcerik>
            <SmtpFormu
              saltOkunur={!duzenler}
              v={v.smtp ? { host: v.smtp.host, port: String(v.smtp.port), guvenli: v.smtp.guvenli, kullanici: v.smtp.kullanici, gonderenAd: v.smtp.gonderenAd, gonderenEposta: v.smtp.gonderenEposta } : null}
            />
          </KartIcerik>
        </Kart>
        <Kart>
          <KartBaslik>
            <KartAdi>Şablonlar</KartAdi>
            <KartAciklama>{"{{degisken}}"} biçimindeki alanlar gönderimde doldurulur. HTML kullanılabilir.</KartAciklama>
          </KartBaslik>
          <KartIcerik className="space-y-3">
            {sablonlar.map((s) => (
              <SablonFormu key={s.kod} s={s} saltOkunur={!duzenler} />
            ))}
          </KartIcerik>
        </Kart>
      </div>
    </>
  );
}
