import Link from "next/link";
import { Activity, Ban, Flag, MessageCircle, ShieldCheck, Sparkles, UserPlus, Users } from "lucide-react";
import { env } from "@/lib/env";
import { swipeup, swipeupAcikMi, type SuBakim, type SuOzet } from "@/modules/swipeup/istemci";
import { Istatistik, Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, Rozet } from "@/components/ui";
import { SuBakimFormu } from "./islemler";
import { guvenli, MiniGrafik, SuHata, zaman } from "./yardimci";

export const dynamic = "force-dynamic";

export default async function SwipeUpOzet() {
  if (!swipeupAcikMi()) return null;
  const t = env().TENANT_MODE === "subdomain" ? "/swipeup" : "/admin/swipeup";
  const [o, b] = await Promise.all([guvenli(() => swipeup<SuOzet>("overview")), guvenli(() => swipeup<SuBakim>("maintenance"))]);
  if (o.hata !== null) return <SuHata mesaj={o.hata} />;
  const v = o.veri;

  const bekleyenler = [
    { ad: "Açık şikayet", n: v.reportsOpen, yol: "/sikayetler" },
    { ad: "İtiraz", n: v.appealsOpen, yol: "/itirazlar" },
    { ad: "Doğrulama bekleyen", n: v.verifyOpen, yol: "/dogrulama" },
    { ad: "Otomatik tespit", n: v.flagsOpen, yol: "/moderasyon" },
    { ad: "Destek talebi", n: v.supportOpen, yol: "/destek" },
    { ad: "Bekleyen sipariş", n: v.ordersOpen, yol: "/siparisler" },
    { ad: "Kazanç ödemesi", n: v.payoutsOpen, yol: "/odemeler" },
    { ad: "İstemci hatası", n: v.errorsOpen },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Istatistik ikon={Users} etiket="Kullanıcı" deger={v.users.toLocaleString("tr-TR")} alt={`${v.plusUsers} SwipeUp+ · ${v.verifiedUsers} doğrulanmış`} href={`${t}/kullanicilar`} />
        <Istatistik ikon={Activity} etiket="Son 24 saatte aktif" deger={v.active24.toLocaleString("tr-TR")} alt={`Şu an çevrimiçi: ${v.online}`} />
        <Istatistik ikon={UserPlus} etiket="Yeni kayıt (7 gün)" deger={v.new7.toLocaleString("tr-TR")} alt={`Bugün: ${v.newToday}`} />
        <Istatistik ikon={Ban} etiket="Yasaklı / askıda" deger={v.banned.toLocaleString("tr-TR")} alt="Durumu aktif olmayan hesaplar" href={`${t}/kullanicilar?durum=banned`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Kart className="lg:col-span-2">
          <KartBaslik>
            <KartAdi>Son 14 gün</KartAdi>
            <KartAciklama>Türkiye saatine göre günlük</KartAciklama>
          </KartBaslik>
          <KartIcerik className="grid gap-6 sm:grid-cols-3">
            <MiniGrafik seri={v.series.users} etiket="Yeni kullanıcı" />
            <MiniGrafik seri={v.series.messages} etiket="Mesaj" />
            <MiniGrafik seri={v.series.matches} etiket="Eşleşme" />
          </KartIcerik>
        </Kart>

        <Kart>
          <KartBaslik>
            <KartAdi className="flex items-center gap-2">
              Bakım modu
              {b.veri?.on ? <Rozet tur="tehlike">Açık</Rozet> : <Rozet tur="basari">Kapalı</Rozet>}
            </KartAdi>
            <KartAciklama>
              {b.veri?.on ? `Uygulama kullanıcılara kapalı${b.veri.at ? ` · ${zaman(b.veri.at)}` : ""}` : "Açıldığında uygulama kullanıcılara kapanır, panel çalışmaya devam eder."}
            </KartAciklama>
          </KartBaslik>
          <KartIcerik>
            {b.hata !== null ? <SuHata mesaj={b.hata} /> : <SuBakimFormu acik={!!b.veri.on} mesaj={b.veri.message} />}
          </KartIcerik>
        </Kart>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Kart className="lg:col-span-2">
          <KartBaslik>
            <KartAdi>Bekleyen işler</KartAdi>
            <KartAciklama>Tıklayıp ilgili bölümde sonuçlandırın</KartAciklama>
          </KartBaslik>
          <KartIcerik>
            <ul className="grid gap-2 sm:grid-cols-2">
              {bekleyenler.map((x) => {
                const icerik = (
                  <>
                    <span className="text-sm">{x.ad}</span>
                    <span className={`rounded-full px-2 text-sm font-semibold tabular-nums ${x.n ? "bg-warning/15 text-warning" : "text-muted-foreground"}`}>{x.n}</span>
                  </>
                );
                return (
                  <li key={x.ad}>
                    {x.yol ? (
                      <Link href={`${t}${x.yol}`} className="flex items-center justify-between rounded-xl border px-3 py-2.5 transition hover:bg-accent">
                        {icerik}
                      </Link>
                    ) : (
                      <div className="flex items-center justify-between rounded-xl border px-3 py-2.5">{icerik}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </KartIcerik>
        </Kart>
        <Kart>
          <KartBaslik>
            <KartAdi>Bugün</KartAdi>
          </KartBaslik>
          <KartIcerik className="space-y-3 text-sm">
            {[
              [MessageCircle, "Mesaj", v.messagesToday],
              [Sparkles, "Toplam eşleşme", v.matches],
              [Flag, "Gönderi", v.posts],
              [ShieldCheck, "24 saatlik hikaye", v.stories],
            ].map(([Ikon, ad, n]) => {
              const I = Ikon as typeof Users;
              return (
                <div key={ad as string} className="flex items-center gap-3">
                  <I className="h-4 w-4 text-primary" />
                  <span className="flex-1 text-muted-foreground">{ad as string}</span>
                  <span className="font-medium tabular-nums">{(n as number).toLocaleString("tr-TR")}</span>
                </div>
              );
            })}
            <p className="border-t pt-3 text-xs text-muted-foreground">Medya deposu: {v.mediaMB.toLocaleString("tr-TR")} MB</p>
          </KartIcerik>
        </Kart>
      </div>
    </div>
  );
}
