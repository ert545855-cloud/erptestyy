import { izinVar, kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { hesapGetir } from "@/modules/baglanti/servis";
import { DRIVE_TUR, driveDonusAdresi, driveYapilandirildi, sonYedekler } from "@/modules/yedek/servis";
import { Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, Rozet, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir, Uyari } from "@/components/ui";
import { DriveIslemleri } from "./formlar";

export const metadata = { title: "Google Drive yedeği" };

const SONUC: Record<string, { tur: "basari" | "hata" | "uyari"; metin: string }> = {
  ok: { tur: "basari", metin: "Google Drive bağlandı ve ilk yedek alındı." },
  reddedildi: { tur: "uyari", metin: "Google'da izin verilmedi." },
  gecersiz: { tur: "hata", metin: "İzin isteğinin süresi dolmuş ya da başka bir oturuma ait; tekrar deneyin." },
  hata: { tur: "hata", metin: "Google bağlantısı kurulamadı; tekrar deneyin." },
  yapilandirilmadi: { tur: "hata", metin: "Google Drive bu sunucuda henüz yapılandırılmamış; sistem yöneticisine bildirin." },
};
const zaman = (d: Date) => d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function DriveYedek({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ sonuc?: string }> }) {
  const { firma } = await params;
  const sonuc = SONUC[(await searchParams).sonuc ?? ""];
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "eklentiler");
  const { h, liste } = await kiraciOku(k, async (tx) => ({ h: await hesapGetir(tx, DRIVE_TUR), liste: await sonYedekler(tx) }));
  const bagli = !!h?.aktif;
  const duzenler = izinVar(k, "eklentiler", "duzenle") && !k.saltOkunur;
  const acik = k.aktifEklentiler.has("drive_yedek");
  const eposta = (h?.ayarlar as { eposta?: string } | undefined)?.eposta;

  return (
    <>
      <SayfaBasligi baslik="Google Drive yedeği" aciklama="Her gece tüm verilerinizin (ürün, stok, cari, belge, kasa) Excel yedeği kendi Google Drive'ınıza konur; son 30 yedek saklanır." />
      {sonuc && (
        <Uyari tur={sonuc.tur} className="mb-4">
          {sonuc.metin}
        </Uyari>
      )}
      {!acik && (
        <Uyari tur="uyari" className="mb-4">
          Google Drive Yedeği eklentisi kapalı; Eklentiler sayfasından açın.
        </Uyari>
      )}
      {!driveYapilandirildi() && (
        <Uyari tur="uyari" className="mb-4">
          Google Drive bu sunucuda henüz yapılandırılmamış. Yönetici, Google Cloud&apos;da OAuth istemcisi açıp yönlendirme adresi olarak <code>{driveDonusAdresi()}</code> girmeli.
        </Uyari>
      )}
      {h?.sonHata && bagli && (
        <Uyari tur="hata" className="mb-4">
          Son yedek hatası: {h.sonHata}
        </Uyari>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Kart>
          <KartBaslik>
            <KartAdi>Bağlantı</KartAdi>
            <KartAciklama>Uygulama yalnız kendi oluşturduğu yedek dosyalarını görebilir; Drive&apos;ınızdaki diğer dosyalara erişmez.</KartAciklama>
          </KartBaslik>
          <KartIcerik className="space-y-3 text-sm">
            <div>
              Durum: {bagli ? <Rozet tur="basari">Bağlı{eposta ? ` · ${eposta}` : ""}</Rozet> : <Rozet tur="gri">Bağlı değil</Rozet>}
            </div>
            {duzenler && acik && driveYapilandirildi() && (
              <>
                <a
                  href={`/api/yedek/google/yetki?firma=${encodeURIComponent(firma)}`}
                  className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
                >
                  {bagli ? "Başka Google hesabı bağla" : "Google Drive'ı bağla"}
                </a>
                {bagli && <DriveIslemleri />}
              </>
            )}
          </KartIcerik>
        </Kart>
        <div className="lg:col-span-2">
          <h2 className="mb-2 font-semibold">Son yedekler</h2>
          {liste.length === 0 ? (
            <Kart className="px-5 py-10 text-center text-sm text-muted-foreground">Henüz yedek alınmadı.</Kart>
          ) : (
            <Tablo>
              <TBaslik>
                <TSatir>
                  <TB>Zaman</TB>
                  <TB>Dosya</TB>
                  <TB className="text-right">Boyut</TB>
                  <TB>Durum</TB>
                </TSatir>
              </TBaslik>
              <TGovde>
                {liste.map((y) => (
                  <TSatir key={y.id}>
                    <TH className="whitespace-nowrap">{zaman(y.createdAt)}</TH>
                    <TH>
                      {y.uzakId ? (
                        <a href={`https://drive.google.com/file/d/${y.uzakId}/view`} target="_blank" rel="noopener noreferrer" className="hover:underline">
                          {y.dosyaAdi}
                        </a>
                      ) : (
                        y.dosyaAdi
                      )}
                    </TH>
                    <TH className="text-right tabular-nums">{y.boyut ? `${Math.ceil(y.boyut / 1024)} KB` : "—"}</TH>
                    <TH>
                      {y.durum === "basarili" ? (
                        <Rozet tur="basari">Yüklendi</Rozet>
                      ) : (
                        <Rozet tur="tehlike" title={y.hata ?? undefined}>
                          Hata
                        </Rozet>
                      )}
                    </TH>
                  </TSatir>
                ))}
              </TGovde>
            </Tablo>
          )}
        </div>
      </div>
    </>
  );
}
