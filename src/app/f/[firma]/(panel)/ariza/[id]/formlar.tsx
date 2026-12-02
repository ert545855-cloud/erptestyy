"use client";

import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Girdi, MetinAlani } from "@/components/ui";
import { cozumEylemi, yorumEylemi } from "../eylemler";

export function CozumFormu({ id, cozumNotu, maliyet, kilitli }: { id: string; cozumNotu: string; maliyet: string; kilitli: boolean }) {
  return (
    <IslemFormu eylem={cozumEylemi} className="space-y-3">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="id" value={id} />
          <Alan etiket="Yapılan iş / çözüm" ad="cozumNotu">
            <MetinAlani id="cozumNotu" name="cozumNotu" rows={3} defaultValue={cozumNotu} placeholder="Ör. Motor kontaktörü değiştirildi, test edildi." />
          </Alan>
          <Alan etiket="Maliyet (malzeme + işçilik, KDV hariç)" ad="maliyet" hata={hatalar.maliyet} aciklama={kilitli ? "Faturası kesildiği için değiştirilemez" : undefined}>
            <Girdi id="maliyet" name="maliyet" inputMode="decimal" defaultValue={maliyet} readOnly={kilitli} className="max-w-48" />
          </Alan>
          <GonderDugmesi tur="ikincil" boyut="kucuk">Kaydet</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function YorumFormu({ id }: { id: string }) {
  return (
    <IslemFormu eylem={yorumEylemi} sifirla className="flex gap-2">
      {() => (
        <>
          <input type="hidden" name="id" value={id} />
          <Girdi name="metin" placeholder="Not ekle (ör. yedek parça siparişi verildi)" className="flex-1" />
          <GonderDugmesi tur="ikincil" bekleme="…">Ekle</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
