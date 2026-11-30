"use client";

import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi, MetinAlani, Rozet } from "@/components/ui";
import { sablonEylemi, smtpEylemi } from "../eylemler";

export function SmtpFormu({
  v,
  saltOkunur,
}: {
  v: { host: string; port: string; guvenli: boolean; kullanici: string; gonderenAd: string; gonderenEposta: string } | null;
  saltOkunur: boolean;
}) {
  return (
    <IslemFormu eylem={smtpEylemi} className="space-y-3">
      {({ hatalar }) => (
        <fieldset disabled={saltOkunur} className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <Alan etiket="SMTP sunucusu" ad="host" hata={hatalar.host} className="col-span-2">
              <Girdi id="host" name="host" defaultValue={v?.host ?? "smtp.hostinger.com"} />
            </Alan>
            <Alan etiket="Port" ad="port" hata={hatalar.port}>
              <Girdi id="port" name="port" inputMode="numeric" defaultValue={v?.port ?? "465"} />
            </Alan>
            <Alan etiket="Kullanıcı" ad="kullanici" hata={hatalar.kullanici} className="col-span-2">
              <Girdi id="kullanici" name="kullanici" defaultValue={v?.kullanici} autoComplete="off" />
            </Alan>
            <Alan etiket="Parola" ad="parola" aciklama={v ? "Değiştirmek için girin" : undefined}>
              <Girdi id="parola" name="parola" type="password" autoComplete="new-password" />
            </Alan>
            <Alan etiket="Gönderen adı" ad="gonderenAd" hata={hatalar.gonderenAd}>
              <Girdi id="gonderenAd" name="gonderenAd" defaultValue={v?.gonderenAd} />
            </Alan>
            <Alan etiket="Gönderen e-posta" ad="gonderenEposta" hata={hatalar.gonderenEposta} className="col-span-2">
              <Girdi id="gonderenEposta" name="gonderenEposta" defaultValue={v?.gonderenEposta} />
            </Alan>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="guvenli" defaultChecked={v?.guvenli ?? true} /> SSL/TLS (465 için açık)
          </label>
          <div className="flex flex-wrap gap-2">
            <GonderDugmesi name="islem" value="kaydet">Kaydet</GonderDugmesi>
            <GonderDugmesi name="islem" value="test" tur="cerceve" bekleme="Test ediliyor…">Kaydet ve test et</GonderDugmesi>
            {v && <GonderDugmesi name="islem" value="kaldir" tur="hayalet">Kaldır</GonderDugmesi>}
          </div>
        </fieldset>
      )}
    </IslemFormu>
  );
}

export function SablonFormu({
  s,
  saltOkunur,
}: {
  s: { kod: string; ad: string; degiskenler: string[]; konu: string; govde: string; ozel: boolean };
  saltOkunur: boolean;
}) {
  return (
    <details className="rounded-lg border p-3">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        {s.ad} {s.ozel && <Rozet>Özelleştirilmiş</Rozet>}
      </summary>
      <IslemFormu eylem={sablonEylemi} className="mt-3 space-y-3">
        {() => (
          <fieldset disabled={saltOkunur} className="space-y-3">
            <input type="hidden" name="kod" value={s.kod} />
            <p className="text-xs text-muted-foreground">Değişkenler: {s.degiskenler.map((d) => `{{${d}}}`).join(", ")}</p>
            <Alan etiket="Konu"><Girdi name="konu" defaultValue={s.konu} /></Alan>
            <Alan etiket="Gövde (HTML)"><MetinAlani name="govde" rows={6} className="font-mono text-xs" defaultValue={s.govde} /></Alan>
            <div className="flex gap-2">
              <GonderDugmesi name="islem" value="kaydet" boyut="kucuk">Kaydet</GonderDugmesi>
              {s.ozel && <GonderDugmesi name="islem" value="sifirla" boyut="kucuk" tur="hayalet">Varsayılana dön</GonderDugmesi>}
            </div>
          </fieldset>
        )}
      </IslemFormu>
    </details>
  );
}
