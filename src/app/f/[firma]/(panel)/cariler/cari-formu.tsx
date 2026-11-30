"use client";

import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi, MetinAlani, Secim } from "@/components/ui";
import { cariKaydetEylemi } from "./eylemler";

export type CariVarsayilan = {
  id?: string;
  tip?: string;
  kod?: string | null;
  unvan?: string;
  vergiNo?: string | null;
  vergiDairesi?: string | null;
  adres?: string | null;
  il?: string | null;
  ilce?: string | null;
  telefon?: string | null;
  eposta?: string | null;
  riskLimiti?: string;
  vadeGun?: number;
  notlar?: string | null;
};

export function CariFormu({ taban, v = {}, saltOkunur }: { taban: string; v?: CariVarsayilan; saltOkunur?: boolean }) {
  return (
    <IslemFormu eylem={cariKaydetEylemi} className="space-y-4">
      {({ hatalar }) => (
        <fieldset disabled={saltOkunur} className="space-y-4">
          <input type="hidden" name="taban" value={taban} />
          {v.id && <input type="hidden" name="id" value={v.id} />}
          <div className="grid gap-4 sm:grid-cols-3">
            <Alan etiket="Tip" ad="tip" hata={hatalar.tip}>
              <Secim id="tip" name="tip" defaultValue={v.tip ?? "musteri"}>
                <option value="musteri">Müşteri</option>
                <option value="tedarikci">Tedarikçi</option>
                <option value="her_ikisi">Müşteri + Tedarikçi</option>
              </Secim>
            </Alan>
            <Alan etiket="Kod" ad="kod" hata={hatalar.kod} aciklama="Boş bırakılırsa otomatik">
              <Girdi id="kod" name="kod" defaultValue={v.kod ?? ""} />
            </Alan>
            <Alan etiket="Vade (gün)" ad="vadeGun" hata={hatalar.vadeGun}>
              <Girdi id="vadeGun" name="vadeGun" inputMode="numeric" defaultValue={v.vadeGun ?? 0} />
            </Alan>
          </div>
          <Alan etiket="Unvan / Ad soyad" ad="unvan" hata={hatalar.unvan}>
            <Girdi id="unvan" name="unvan" defaultValue={v.unvan ?? ""} />
          </Alan>
          <div className="grid gap-4 sm:grid-cols-2">
            <Alan etiket="Vergi no / T.C. kimlik no" ad="vergiNo" hata={hatalar.vergiNo}>
              <Girdi id="vergiNo" name="vergiNo" inputMode="numeric" maxLength={11} defaultValue={v.vergiNo ?? ""} />
            </Alan>
            <Alan etiket="Vergi dairesi" ad="vergiDairesi">
              <Girdi id="vergiDairesi" name="vergiDairesi" defaultValue={v.vergiDairesi ?? ""} />
            </Alan>
            <Alan etiket="Telefon" ad="telefon">
              <Girdi id="telefon" name="telefon" type="tel" defaultValue={v.telefon ?? ""} />
            </Alan>
            <Alan etiket="E-posta" ad="eposta" hata={hatalar.eposta}>
              <Girdi id="eposta" name="eposta" type="email" defaultValue={v.eposta ?? ""} />
            </Alan>
          </div>
          <Alan etiket="Adres" ad="adres">
            <MetinAlani id="adres" name="adres" rows={2} defaultValue={v.adres ?? ""} />
          </Alan>
          <div className="grid gap-4 sm:grid-cols-3">
            <Alan etiket="İl" ad="il">
              <Girdi id="il" name="il" defaultValue={v.il ?? ""} />
            </Alan>
            <Alan etiket="İlçe" ad="ilce">
              <Girdi id="ilce" name="ilce" defaultValue={v.ilce ?? ""} />
            </Alan>
            <Alan etiket="Risk limiti (₺)" ad="riskLimiti" hata={hatalar.riskLimiti} aciklama="Boş = limitsiz">
              <Girdi id="riskLimiti" name="riskLimiti" inputMode="decimal" defaultValue={v.riskLimiti ?? ""} />
            </Alan>
          </div>
          <Alan etiket="Notlar" ad="notlar">
            <MetinAlani id="notlar" name="notlar" rows={2} defaultValue={v.notlar ?? ""} />
          </Alan>
          <GonderDugmesi>Kaydet</GonderDugmesi>
        </fieldset>
      )}
    </IslemFormu>
  );
}
