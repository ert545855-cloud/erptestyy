import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { siteGecmisi, siteListesi } from "@/modules/site-izleme/servis";
import { Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, Rozet, SayfaBasligi, Uyari } from "@/components/ui";
import { SiteEkleFormu, SiteIslemleri } from "./formlar";

export const metadata = { title: "Web siteleri" };

const zaman = (d: Date | null) => (d ? d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");

export default async function SiteIzleme({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "eklentiler");
  const { siteler, gecmisler } = await kiraciOku(k, async (tx) => {
    const siteler = await siteListesi(tx);
    const gecmisler = Object.fromEntries(await Promise.all(siteler.map(async (s) => [s.id, await siteGecmisi(tx, s.id)] as const)));
    return { siteler, gecmisler };
  });
  const duzenler = izinVar(k, "eklentiler", "duzenle") && !k.saltOkunur;
  const cokenler = siteler.filter((s) => s.aktif && s.sonDurum === "cokmus").length;

  return (
    <>
      <SayfaBasligi baslik="Web siteleri" aciklama="Siteleriniz 5 dakikada bir kontrol edilir; çöktüğünde, düzeldiğinde ve SSL sertifikası bitmek üzereyken haber verilir." />
      {!k.aktifEklentiler.has("site_izleme") && (
        <Uyari tur="uyari" className="mb-4">
          Web Sitesi İzleme eklentisi kapalı; Eklentiler sayfasından açın.
        </Uyari>
      )}
      {cokenler > 0 && (
        <Uyari tur="hata" className="mb-4">
          {cokenler} site şu an erişilemiyor.
        </Uyari>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {siteler.length === 0 && <Kart className="px-5 py-10 text-center text-sm text-muted-foreground">Henüz izlenen site yok.</Kart>}
          {siteler.map((s) => {
            const sslGun = s.sslBitis ? Math.floor((s.sslBitis.getTime() - Date.now()) / 86_400_000) : null;
            const g = gecmisler[s.id] ?? [];
            const enUzun = Math.max(1, ...g.map((x) => x.sureMs ?? 0));
            return (
              <Kart key={s.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    aria-hidden
                    className={`h-2.5 w-2.5 rounded-full ${!s.aktif ? "bg-muted-foreground" : s.sonDurum === "ayakta" ? "bg-success shadow-[0_0_8px_var(--success)]" : s.sonDurum === "cokmus" ? "bg-destructive shadow-[0_0_8px_var(--destructive)]" : "bg-warning"}`}
                  />
                  <span className="font-medium">{s.ad}</span>
                  <Rozet tur={!s.aktif ? "gri" : s.sonDurum === "ayakta" ? "basari" : s.sonDurum === "cokmus" ? "tehlike" : "uyari"}>
                    {!s.aktif ? "Durduruldu" : s.sonDurum === "ayakta" ? "Erişilebilir" : s.sonDurum === "cokmus" ? "Erişilemiyor" : "Bekleniyor"}
                  </Rozet>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="truncate text-sm text-muted-foreground hover:underline">
                    {s.url}
                  </a>
                </div>
                {s.sonHata && s.sonDurum === "cokmus" && <p className="text-sm text-destructive">{s.sonHata}</p>}
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted-foreground">Son 24 saat</dt>
                    <dd className="font-semibold tabular-nums">{s.erisim24 !== null ? `%${s.erisim24.toFixed(s.erisim24 === 100 ? 0 : 2)}` : "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Son 7 gün</dt>
                    <dd className="font-semibold tabular-nums">{s.erisim7 !== null ? `%${s.erisim7.toFixed(s.erisim7 === 100 ? 0 : 2)}` : "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Ort. yanıt</dt>
                    <dd className="font-semibold tabular-nums">{s.ortSure24 !== null ? `${s.ortSure24} ms` : s.sonSureMs ? `${s.sonSureMs} ms` : "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">SSL</dt>
                    <dd className={`font-semibold tabular-nums ${sslGun !== null && sslGun <= 14 ? "text-destructive" : ""}`}>
                      {sslGun === null ? "—" : sslGun < 0 ? "Süresi doldu" : `${sslGun} gün kaldı`}
                    </dd>
                  </div>
                </dl>
                {g.length > 0 && (
                  <div>
                    <div className="flex h-10 items-end gap-px" role="img" aria-label="Son 24 saatin kontrolleri">
                      {g.slice(-96).map((x, i) => (
                        <span
                          key={i}
                          title={`${zaman(x.zaman)} · ${x.basarili ? `${x.sureMs} ms` : x.hata}`}
                          className={`flex-1 rounded-sm ${x.basarili ? "bg-success/70" : "bg-destructive"}`}
                          style={{ height: x.basarili ? `${Math.max(15, ((x.sureMs ?? 0) / enUzun) * 100)}%` : "100%" }}
                        />
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">Son 24 saat · çubuk yüksekliği yanıt süresi, kırmızı erişilemeyen kontrol</p>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
                  <span>Son kontrol: {zaman(s.sonKontrol)}{s.arananMetin ? ` · aranan metin: "${s.arananMetin}"` : ""}</span>
                  {duzenler && <SiteIslemleri id={s.id} aktif={s.aktif} />}
                </div>
              </Kart>
            );
          })}
        </div>
        {duzenler && (
          <Kart className="h-fit">
            <KartBaslik>
              <KartAdi>Site ekle</KartAdi>
              <KartAciklama>En fazla 20 site. Uyarılar bildirim ve e-posta olarak yöneticilere gider.</KartAciklama>
            </KartBaslik>
            <KartIcerik>
              <SiteEkleFormu />
            </KartIcerik>
          </Kart>
        )}
      </div>
    </>
  );
}
