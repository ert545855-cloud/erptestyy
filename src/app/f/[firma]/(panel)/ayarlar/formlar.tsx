"use client";

import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi, MetinAlani } from "@/components/ui";
import { firmaBilgiEylemi } from "./eylemler";

export function FirmaBilgiFormu({ v, saltOkunur }: { v: Record<string, string>; saltOkunur?: boolean }) {
  return (
    <IslemFormu eylem={firmaBilgiEylemi} className="space-y-4">
      {({ hatalar }) => (
        <fieldset disabled={saltOkunur} className="space-y-4">
          <Alan etiket="Firma unvanı" ad="ad" hata={hatalar.ad}>
            <Girdi id="ad" name="ad" defaultValue={v.ad} />
          </Alan>
          <div className="grid gap-4 sm:grid-cols-2">
            <Alan etiket="Vergi no" ad="vergiNo"><Girdi id="vergiNo" name="vergiNo" defaultValue={v.vergiNo} /></Alan>
            <Alan etiket="Vergi dairesi" ad="vergiDairesi"><Girdi id="vergiDairesi" name="vergiDairesi" defaultValue={v.vergiDairesi} /></Alan>
            <Alan etiket="Telefon" ad="telefon"><Girdi id="telefon" name="telefon" defaultValue={v.telefon} /></Alan>
            <Alan etiket="E-posta" ad="eposta" hata={hatalar.eposta}><Girdi id="eposta" name="eposta" defaultValue={v.eposta} /></Alan>
          </div>
          <Alan etiket="Adres" ad="adres"><MetinAlani id="adres" name="adres" rows={2} defaultValue={v.adres} /></Alan>
          <Alan etiket="Logo adresi (belgelerde ve e-postalarda)" ad="logoUrl" hata={hatalar.logoUrl}>
            <Girdi id="logoUrl" name="logoUrl" defaultValue={v.logoUrl} placeholder="https://…/logo.png" />
          </Alan>
          <GonderDugmesi>Kaydet</GonderDugmesi>
        </fieldset>
      )}
    </IslemFormu>
  );
}
