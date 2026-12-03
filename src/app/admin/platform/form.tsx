"use client";

import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi } from "@/components/ui";
import { epostaYenidenDeneEylemi, hostingerKaydetEylemi, iyzicoKaydetEylemi, smtpKaydetEylemi } from "./eylemler";

export function SmtpFormu({
  d,
}: {
  d: { host: string; port: string; guvenli: boolean; kullanici: string; gonderenAd: string; gonderenEposta: string; sifreVar: boolean };
}) {
  return (
    <IslemFormu eylem={smtpKaydetEylemi} className="space-y-3">
      {() => (
        <>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <Alan etiket="SMTP sunucusu"><Girdi name="host" defaultValue={d.host} /></Alan>
            </div>
            <Alan etiket="Port"><Girdi name="port" inputMode="numeric" defaultValue={d.port} /></Alan>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="guvenli" defaultChecked={d.guvenli} /> SSL/TLS (465 için açık, 587 için kapalı)</label>
          <Alan etiket="Kullanıcı (e-posta adresi)"><Girdi name="kullanici" type="email" autoComplete="off" defaultValue={d.kullanici} placeholder="info@swipeverse.net" /></Alan>
          <Alan etiket="Şifre" aciklama={d.sifreVar ? "Kayıtlı. Değiştirmek için yazın." : undefined}>
            <Girdi name="sifre" type="password" autoComplete="new-password" placeholder={d.sifreVar ? "••••••••" : ""} />
          </Alan>
          <div className="grid grid-cols-2 gap-2">
            <Alan etiket="Gönderen adı"><Girdi name="gonderenAd" defaultValue={d.gonderenAd} /></Alan>
            <Alan etiket="Gönderen adresi" aciklama="Boş = kullanıcı"><Girdi name="gonderenEposta" type="email" defaultValue={d.gonderenEposta} /></Alan>
          </div>
          <GonderDugmesi boyut="kucuk" bekleme="Deneniyor…">Kaydet ve test e-postası gönder</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function YenidenDeneDugmesi() {
  return (
    <IslemFormu eylem={epostaYenidenDeneEylemi}>
      {() => (
        <GonderDugmesi tur="cerceve" boyut="kucuk" bekleme="Gönderiliyor…">
          Son 3 günün hatalı e-postalarını yeniden gönder
        </GonderDugmesi>
      )}
    </IslemFormu>
  );
}

export function HostingerFormu({ d }: { d: { anaSite: string; alanAdiKarTl: string; tokenMaske: string | null } }) {
  return (
    <IslemFormu eylem={hostingerKaydetEylemi} className="space-y-3">
      {() => (
        <>
          <Alan etiket="API anahtarı" aciklama={d.tokenMaske ? `Kayıtlı (${d.tokenMaske}). Değiştirmek için yazın.` : undefined}>
            <Girdi name="token" type="password" autoComplete="off" />
          </Alan>
          <Alan etiket="Ana site" aciklama="Alan adlarının bağlanacağı, bu uygulamanın çalıştığı site"><Girdi name="anaSite" defaultValue={d.anaSite} /></Alan>
          <Alan etiket="Alan adı başına kâr (₺)" aciklama="Hostinger fiyatına (KDV dahil) eklenir"><Girdi name="alanAdiKarTl" inputMode="decimal" defaultValue={d.alanAdiKarTl} /></Alan>
          <GonderDugmesi boyut="kucuk" bekleme="Doğrulanıyor…">Doğrula ve kaydet</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function IyzicoFormu({ d }: { d: { merchantId: string; canli: boolean; apiMaske: string | null } }) {
  return (
    <IslemFormu eylem={iyzicoKaydetEylemi} className="space-y-3">
      {() => (
        <>
          <Alan etiket="API anahtarı" aciklama={d.apiMaske ? `Kayıtlı (${d.apiMaske}). Değiştirmek için yazın.` : undefined}>
            <Girdi name="apiKey" type="password" autoComplete="off" />
          </Alan>
          <Alan etiket="Güvenlik anahtarı (secret)" aciklama={d.apiMaske ? "Kayıtlı. Değiştirmek için yazın." : undefined}>
            <Girdi name="secretKey" type="password" autoComplete="off" />
          </Alan>
          <Alan etiket="Üye işyeri no" aciklama="Webhook imzası için gerekli"><Girdi name="merchantId" defaultValue={d.merchantId} /></Alan>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="canli" defaultChecked={d.canli} /> Canlı ortam (kapalıysa sandbox)</label>
          <GonderDugmesi boyut="kucuk">Kaydet</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
