"use client";

import { useRef } from "react";
import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Girdi, Secim } from "@/components/ui";
import { bayiIslemEylemi, bayiKaydetEylemi } from "./eylemler";

export function BayiFormu({ cariler }: { cariler: { id: string; unvan: string }[] }) {
  return (
    <IslemFormu eylem={bayiKaydetEylemi} sifirla className="space-y-3">
      {({ hatalar }) => (
        <>
          <Alan etiket="Müşteri (cari)" hata={hatalar.cariId?.[0]}>
            <Secim name="cariId" defaultValue="">
              <option value="">Seçin…</option>
              {cariler.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.unvan}
                </option>
              ))}
            </Secim>
          </Alan>
          <div className="grid grid-cols-2 gap-3">
            <Alan etiket="Bayi iskontosu (%)" hata={hatalar.iskonto?.[0]}>
              <Girdi name="iskonto" inputMode="decimal" defaultValue="10" />
            </Alan>
            <Alan etiket="En az sipariş (₺, KDV dahil)" hata={hatalar.min?.[0]}>
              <Girdi name="min" inputMode="decimal" placeholder="0" />
            </Alan>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="stokGizle" defaultChecked />
            Stok miktarını gizle (yalnız &quot;stokta / az / yok&quot; göster)
          </label>
          <GonderDugmesi>Bayi ekle</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function BayiIslemleri({ id, aktif, mesajVar }: { id: string; aktif: boolean; mesajVar: boolean }) {
  const islem = useRef<HTMLInputElement>(null);
  const sec = (d: string) => () => islem.current && (islem.current.value = d);
  return (
    <IslemFormu eylem={bayiIslemEylemi} className="flex flex-wrap gap-2">
      {() => (
        <>
          <input type="hidden" name="id" value={id} />
          <input ref={islem} type="hidden" name="islem" defaultValue="gonder" />
          {mesajVar && (
            <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Gönderiliyor…" onClick={sec("gonder")}>
              Bağlantıyı SMS/WhatsApp ile gönder
            </GonderDugmesi>
          )}
          <GonderDugmesi boyut="kucuk" tur="hayalet" bekleme="…" onClick={sec("yenile")}>
            Bağlantıyı yenile
          </GonderDugmesi>
          <GonderDugmesi boyut="kucuk" tur="hayalet" bekleme="…" onClick={sec(aktif ? "kapat" : "ac")}>
            {aktif ? "Erişimi kapat" : "Erişimi aç"}
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
