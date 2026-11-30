"use client";

import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi, Secim } from "@/components/ui";
import { denemeUzatEylemi, firmaDurumEylemi, goruntulemeEylemi, paketAtaEylemi } from "../../eylemler";

export function AdminFirmaIslemleri({
  id,
  durum,
  paketler,
  mevcutPaketId,
}: {
  id: string;
  durum: string;
  paketler: { id: string; ad: string }[];
  mevcutPaketId: string | null;
}) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <IslemFormu eylem={firmaDurumEylemi} className="space-y-2">
        {() => (
          <>
            <input type="hidden" name="id" value={id} />
            <Alan etiket="Firma durumu">
              <Secim name="durum" defaultValue={durum}>
                <option value="aktif">Aktif</option>
                <option value="salt_okunur">Salt okunur</option>
                <option value="askida">Askıya al</option>
              </Secim>
            </Alan>
            <Girdi name="sebep" placeholder="Sebep (askıya almada)" />
            <GonderDugmesi boyut="kucuk">Uygula</GonderDugmesi>
          </>
        )}
      </IslemFormu>
      <IslemFormu eylem={denemeUzatEylemi} className="space-y-2">
        {() => (
          <>
            <input type="hidden" name="id" value={id} />
            <Alan etiket="Deneme süresini uzat (gün)">
              <Girdi name="gun" inputMode="numeric" defaultValue="7" />
            </Alan>
            <GonderDugmesi boyut="kucuk">Uzat</GonderDugmesi>
          </>
        )}
      </IslemFormu>
      <IslemFormu eylem={paketAtaEylemi} className="space-y-2">
        {() => (
          <>
            <input type="hidden" name="id" value={id} />
            <Alan etiket="Paket değiştir (ödeme olmadan)">
              <Secim name="paketId" defaultValue={mevcutPaketId ?? undefined}>
                {paketler.map((p) => <option key={p.id} value={p.id}>{p.ad}</option>)}
              </Secim>
            </Alan>
            <GonderDugmesi boyut="kucuk">Değiştir</GonderDugmesi>
          </>
        )}
      </IslemFormu>
      <IslemFormu eylem={goruntulemeEylemi} className="space-y-2">
        {({ hatalar }) => (
          <>
            <input type="hidden" name="id" value={id} />
            <Alan etiket="Destek için görüntüleme modu (1 saat, salt okunur, kayıt altında)" hata={hatalar.sebep}>
              <Girdi name="sebep" placeholder="Sebep / destek talep no" />
            </Alan>
            <GonderDugmesi boyut="kucuk" tur="cerceve">Firma paneline gir</GonderDugmesi>
          </>
        )}
      </IslemFormu>
    </div>
  );
}
