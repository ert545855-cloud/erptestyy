"use client";

import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi } from "@/components/ui";
import { paketGuncelleEylemi } from "../eylemler";

export function PaketFormu({
  p,
}: {
  p: { id: string; kod: string; ad: string; aylik: string; yillik: string; kullaniciLimiti: string; urunLimiti: string; iyzicoAylik: string; iyzicoYillik: string; aktif: boolean; moduller: string };
}) {
  return (
    <IslemFormu eylem={paketGuncelleEylemi} className="space-y-3">
      {() => (
        <>
          <input type="hidden" name="id" value={p.id} />
          <p className="text-xs text-muted-foreground">Kod: {p.kod} · Modüller: {p.moduller}</p>
          <Alan etiket="Ad"><Girdi name="ad" defaultValue={p.ad} /></Alan>
          <div className="grid grid-cols-2 gap-2">
            <Alan etiket="Aylık (₺)"><Girdi name="aylik" defaultValue={p.aylik} /></Alan>
            <Alan etiket="Yıllık (₺)"><Girdi name="yillik" defaultValue={p.yillik} /></Alan>
            <Alan etiket="Kullanıcı limiti" aciklama="Boş = sınırsız"><Girdi name="kullaniciLimiti" defaultValue={p.kullaniciLimiti} /></Alan>
            <Alan etiket="Ürün limiti" aciklama="Boş = sınırsız"><Girdi name="urunLimiti" defaultValue={p.urunLimiti} /></Alan>
          </div>
          <Alan etiket="iyzico aylık plan ref"><Girdi name="iyzicoAylik" defaultValue={p.iyzicoAylik} className="font-mono text-xs" /></Alan>
          <Alan etiket="iyzico yıllık plan ref"><Girdi name="iyzicoYillik" defaultValue={p.iyzicoYillik} className="font-mono text-xs" /></Alan>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="aktif" defaultChecked={p.aktif} /> Satışta</label>
          <GonderDugmesi boyut="kucuk">Kaydet</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
