"use client";

import { useRef } from "react";
import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Girdi } from "@/components/ui";
import { siteEkleEylemi, siteIslemEylemi } from "./eylemler";

export function SiteEkleFormu() {
  return (
    <IslemFormu eylem={siteEkleEylemi} sifirla className="space-y-3">
      {({ hatalar }) => (
        <>
          <Alan etiket="Ad" hata={hatalar.ad?.[0]}>
            <Girdi name="ad" required placeholder="Kurumsal site" />
          </Alan>
          <Alan etiket="Adres" hata={hatalar.url?.[0]}>
            <Girdi name="url" required placeholder="https://ornek.com" inputMode="url" />
          </Alan>
          <Alan etiket="Sayfada olması gereken metin (isteğe bağlı)" hata={hatalar.arananMetin?.[0]} aciklama="Örn. firma adınız. Sayfa açılsa bile bu metin yoksa site 'çökmüş' sayılır (hata sayfası, bakım ekranı).">
            <Girdi name="arananMetin" placeholder="Yiğit Operasyon" />
          </Alan>
          <GonderDugmesi bekleme="Ekleniyor ve kontrol ediliyor…">Siteyi ekle</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function SiteIslemleri({ id, aktif }: { id: string; aktif: boolean }) {
  const islem = useRef<HTMLInputElement>(null);
  const dugme = (deger: string) => () => islem.current && (islem.current.value = deger);
  return (
    <IslemFormu eylem={siteIslemEylemi} className="flex flex-wrap items-center gap-1">
      {() => (
        <>
          <input type="hidden" name="id" value={id} />
          <input ref={islem} type="hidden" name="islem" defaultValue="kontrol" />
          <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Kontrol ediliyor…" onClick={dugme("kontrol")}>
            Şimdi kontrol et
          </GonderDugmesi>
          <GonderDugmesi boyut="kucuk" tur="hayalet" bekleme="…" onClick={dugme(aktif ? "durdur" : "baslat")}>
            {aktif ? "Durdur" : "Başlat"}
          </GonderDugmesi>
          <GonderDugmesi boyut="kucuk" tur="hayalet" bekleme="…" onClick={dugme("sil")} className="text-destructive">
            Sil
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
