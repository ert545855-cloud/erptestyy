import { env } from "@/lib/env";
import { Kart, Rozet, Uyari } from "@/components/ui";
import { platformAyari } from "@/modules/platform/ayarlar";
import { epostaKuyrukOzeti } from "@/modules/eposta/servis";
import { HostingerFormu, IyzicoFormu, SmtpFormu, YenidenDeneDugmesi } from "./form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Platform ayarları" };

const maske = (s: string) => (s.length <= 8 ? "••••" : `${s.slice(0, 4)}…${s.slice(-4)}`);

export default async function PlatformAyarlari() {
  const [smtp, hostinger, iyzico, kuyruk] = await Promise.all([platformAyari("smtp"), platformAyari("hostinger"), platformAyari("iyzico"), epostaKuyrukOzeti()]);
  const e = env();
  const envSmtp = !!e.SMTP_USER;
  const envIyzico = !!e.IYZICO_API_KEY;
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Platform ayarları</h1>
      <p className="mb-6 text-sm text-muted-foreground">Sistem e-postası, alan adı satışı ve platform ödemeleri. Şifreler veritabanında şifreli saklanır ve bir daha gösterilmez; boş bırakırsanız mevcut değer korunur.</p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Kart className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-semibold">Sistem e-postası (SMTP)</h2>
            {smtp ? <Rozet tur="basari">Panelden</Rozet> : envSmtp ? <Rozet>Ortam değişkeni</Rozet> : <Rozet tur="tehlike">Kurulmadı</Rozet>}
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            Şifre sıfırlama, davet, fatura ve bildirim e-postaları buradan gider. Hostinger e-posta için: sunucu <b>smtp.hostinger.com</b>, port <b>465</b>, SSL açık; kullanıcı adı
            e-posta adresinin tamamı (ör. info@swipeverse.net).
          </p>
          <div className="mb-4 grid grid-cols-3 gap-2 text-center text-sm">
            <div className="rounded-lg border p-2"><div className="text-lg font-semibold">{kuyruk.gonderildi}</div><div className="text-xs text-muted-foreground">Gönderildi (7g)</div></div>
            <div className="rounded-lg border p-2"><div className="text-lg font-semibold">{kuyruk.bekleyen}</div><div className="text-xs text-muted-foreground">Bekleyen</div></div>
            <div className="rounded-lg border p-2"><div className="text-lg font-semibold text-destructive">{kuyruk.hatali}</div><div className="text-xs text-muted-foreground">Hatalı</div></div>
          </div>
          {kuyruk.sonHata && <Uyari tur="hata" className="mb-4 break-words text-xs">Son hata: {kuyruk.sonHata.slice(0, 240)}</Uyari>}
          <SmtpFormu
            d={{
              host: smtp?.host ?? "smtp.hostinger.com",
              port: String(smtp?.port ?? 465),
              guvenli: smtp?.guvenli ?? true,
              kullanici: smtp?.kullanici ?? "",
              gonderenAd: smtp?.gonderenAd ?? e.PRODUCT_NAME,
              gonderenEposta: smtp?.gonderenEposta ?? "",
              sifreVar: !!smtp?.sifre,
            }}
          />
          {kuyruk.hatali > 0 && (
            <div className="mt-3">
              <YenidenDeneDugmesi />
            </div>
          )}
        </Kart>

        <Kart className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-semibold">Alan adı satışı (Hostinger API)</h2>
            {hostinger ? <Rozet tur="basari">Bağlı</Rozet> : <Rozet tur="tehlike">Kurulmadı</Rozet>}
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            Firmalar mağazaları için alan adı arayıp satın alır; sistem alan adını Hostinger hesabınızdan kaydeder, ana siteye bağlar ve SSL kurar. Hostinger maliyeti hesabınızdaki
            varsayılan ödeme yönteminden çekilir; müşteriden tahsilat platform iyzico ile yapılır. API anahtarı: hPanel → Profil → API.
          </p>
          <HostingerFormu d={{ anaSite: hostinger?.anaSite ?? new URL(e.APP_URL).hostname, alanAdiKarTl: String(hostinger?.alanAdiKarTl ?? 150), tokenMaske: hostinger ? maske(hostinger.token) : null }} />
        </Kart>

        <Kart className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-semibold">Platform ödemeleri (iyzico)</h2>
            {iyzico ? <Rozet tur="basari">{iyzico.canli ? "Canlı" : "Test (sandbox)"}</Rozet> : envIyzico ? <Rozet>Ortam değişkeni</Rozet> : <Rozet tur="tehlike">Kurulmadı</Rozet>}
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            Abonelik ve alan adı ücretleri bu hesaba tahsil edilir. Firmaların kendi mağaza tahsilatı ayrıdır (her firma Bağlantılar sayfasından kendi iyzico hesabını bağlar). Webhook
            adresi: <code className="break-all">{e.APP_URL}/api/iyzico/webhook</code>
          </p>
          <IyzicoFormu d={{ merchantId: iyzico?.merchantId ?? "", canli: iyzico?.canli ?? false, apiMaske: iyzico ? maske(iyzico.apiKey) : null }} />
        </Kart>
      </div>
    </>
  );
}
