"use client";

import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi } from "@/components/ui";
import { depoKaydetEylemi } from "../urunler/eylemler";

export function DepoFormu({ limit }: { limit: number | null }) {
  return (
    <IslemFormu eylem={depoKaydetEylemi} sifirla className="space-y-3">
      {({ hatalar }) => (
        <>
          {limit !== null && <p className="text-xs text-muted-foreground">Paketinizde en fazla {limit} depo tanımlanabilir.</p>}
          <div className="grid grid-cols-3 gap-3">
            <Alan etiket="Kod" ad="kod" hata={hatalar.kod}>
              <Girdi id="kod" name="kod" maxLength={20} />
            </Alan>
            <Alan etiket="Depo adı" ad="ad" hata={hatalar.ad} className="col-span-2">
              <Girdi id="ad" name="ad" />
            </Alan>
          </div>
          <Alan etiket="Adres" ad="adres">
            <Girdi id="adres" name="adres" />
          </Alan>
          <GonderDugmesi>Depo ekle</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
