import { CheckCircle2, Lock, XCircle } from "lucide-react";
import { tl } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";
import { odemeLinkiBul } from "./veri";
import { OdemeDugmesi } from "./odeme-dugmesi";

export const metadata = { title: "Ödeme", robots: { index: false, follow: false } };

/** Müşterinin açtığı herkese açık ödeme sayfası (giriş gerekmez; bağlantı anahtarı yetkidir) */
export default async function OdemeSayfasi({ params, searchParams }: { params: Promise<{ anahtar: string }>; searchParams: Promise<{ sonuc?: string }> }) {
  const { anahtar } = await params;
  const { sonuc } = await searchParams;
  const v = await odemeLinkiBul(anahtar);
  const gecersiz = !v || v.l.durum === "iptal" || (v.l.durum === "bekliyor" && v.l.sonGecerlilik < new Date()) || v.firma.durum !== "aktif";
  return (
    <main className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-2xl border bg-card p-6 shadow-sm">
        {gecersiz ? (
          <div className="space-y-2 text-center">
            <XCircle className="mx-auto h-10 w-10 text-muted-foreground" />
            <h1 className="text-lg font-semibold">Bu ödeme bağlantısı geçerli değil</h1>
            <p className="text-sm text-muted-foreground">Süresi dolmuş ya da iptal edilmiş olabilir. Güncel bağlantı için firmayla iletişime geçin.</p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              {v.firma.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={v.firma.logoUrl} alt="" className="h-10 w-10 rounded-lg object-contain" />
              ) : (
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary/15 font-semibold text-primary">{v.firma.ad.slice(0, 1)}</span>
              )}
              <div>
                <div className="font-semibold">{v.firma.ad}</div>
                <div className="text-xs text-muted-foreground">Sayın {v.cari.unvan}</div>
              </div>
            </div>
            <div className="rounded-xl bg-muted/40 p-4 text-center">
              <div className="text-xs text-muted-foreground">{v.l.aciklama ?? "Ödenecek tutar"}</div>
              <div className="mt-1 text-3xl font-bold tabular-nums">{tl(v.l.tutarKurus)}</div>
            </div>
            {v.l.durum === "odendi" ? (
              <div className="space-y-1 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
                <p className="font-medium">Ödemeniz alındı, teşekkür ederiz.</p>
                {v.l.odendiAt && <p className="text-xs text-muted-foreground">{tarihYazi(v.l.odendiAt)}</p>}
              </div>
            ) : (
              <>
                {sonuc === "hata" && <p className="text-center text-sm text-destructive">Ödeme tamamlanamadı. Kart bilgilerinizi kontrol edip tekrar deneyin.</p>}
                <OdemeDugmesi kimlikGerekli={v.magaza && !v.cari.tcKimlikNo} ilGerekli={v.magaza && !v.cari.il} anahtar={anahtar} tutar={tl(v.l.tutarKurus)} />
                <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                  <Lock className="h-3.5 w-3.5" /> Kart bilgileriniz iyzico&apos;nun güvenli sayfasında girilir; {v.firma.ad} kart bilginizi görmez.
                </p>
                <p className="text-center text-[11px] text-muted-foreground">Bağlantı {tarihYazi(v.l.sonGecerlilik)} tarihine kadar geçerlidir.</p>
              </>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
