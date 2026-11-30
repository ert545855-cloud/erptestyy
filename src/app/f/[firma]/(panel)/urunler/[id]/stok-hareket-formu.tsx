"use client";

import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi, Secim } from "@/components/ui";
import { stokHareketiEylemi } from "../eylemler";

export function StokHareketFormu({ urunId, depolar }: { urunId: string; depolar: { id: string; ad: string }[] }) {
  return (
    <IslemFormu eylem={stokHareketiEylemi} sifirla className="space-y-3">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="urunId" value={urunId} />
          <div className="grid grid-cols-2 gap-3">
            <Alan etiket="Tip" ad="tip" hata={hatalar.tip}>
              <Secim id="tip" name="tip" defaultValue="giris">
                <option value="giris">Giriş</option>
                <option value="cikis">Çıkış</option>
                <option value="sayim">Sayım (sayılan miktar)</option>
                <option value="fire">Fire</option>
              </Secim>
            </Alan>
            <Alan etiket="Depo" ad="depoId" hata={hatalar.depoId}>
              <Secim id="depoId" name="depoId">
                {depolar.map((d) => (
                  <option key={d.id} value={d.id}>{d.ad}</option>
                ))}
              </Secim>
            </Alan>
          </div>
          <Alan etiket="Miktar" ad="miktar" hata={hatalar.miktar}>
            <Girdi id="miktar" name="miktar" inputMode="decimal" required />
          </Alan>
          <Alan etiket="Açıklama" ad="aciklama">
            <Girdi id="aciklama" name="aciklama" />
          </Alan>
          <GonderDugmesi className="w-full">Kaydet</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
