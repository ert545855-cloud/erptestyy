"use client";

import { useState } from "react";
import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi, Secim } from "@/components/ui";
import { tahsilatEylemi } from "../eylemler";

function bugun() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
}

export function TahsilatFormu({ cariId, hesaplar }: { cariId: string; hesaplar: { id: string; ad: string }[] }) {
  const [yontem, setYontem] = useState("nakit");
  return (
    <IslemFormu eylem={tahsilatEylemi} sifirla className="space-y-3">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="cariId" value={cariId} />
          <div className="grid grid-cols-2 gap-3">
            <Alan etiket="İşlem" ad="yon">
              <Secim id="yon" name="yon" defaultValue="tahsilat">
                <option value="tahsilat">Tahsilat (aldık)</option>
                <option value="odeme">Ödeme (verdik)</option>
              </Secim>
            </Alan>
            <Alan etiket="Yöntem" ad="yontem" hata={hatalar.yontem}>
              <Secim id="yontem" name="yontem" value={yontem} onChange={(e) => setYontem(e.target.value)}>
                <option value="nakit">Nakit</option>
                <option value="havale">Havale/EFT</option>
                <option value="kredi_karti">Kredi kartı</option>
                <option value="cek">Çek</option>
              </Secim>
            </Alan>
            <Alan etiket="Tutar (₺)" ad="tutar" hata={hatalar.tutar}>
              <Girdi id="tutar" name="tutar" inputMode="decimal" required />
            </Alan>
            <Alan etiket="Tarih" ad="tarih" hata={hatalar.tarih}>
              <Girdi id="tarih" name="tarih" defaultValue={bugun()} placeholder="GG.AA.YYYY" />
            </Alan>
          </div>
          {yontem !== "cek" && (
            <Alan etiket="Kasa / banka hesabı" ad="kasaHesapId">
              <Secim id="kasaHesapId" name="kasaHesapId">
                <option value="">— Kasaya işleme —</option>
                {hesaplar.map((h) => <option key={h.id} value={h.id}>{h.ad}</option>)}
              </Secim>
            </Alan>
          )}
          {yontem === "cek" && (
            <div className="grid grid-cols-2 gap-3">
              <Alan etiket="Çek no" ad="cekNo">
                <Girdi id="cekNo" name="cekNo" />
              </Alan>
              <Alan etiket="Çek vadesi" ad="cekVade">
                <Girdi id="cekVade" name="cekVade" placeholder="GG.AA.YYYY" />
              </Alan>
            </div>
          )}
          <Alan etiket="Açıklama" ad="aciklama">
            <Girdi id="aciklama" name="aciklama" />
          </Alan>
          <GonderDugmesi className="w-full">Kaydet</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
