"use client";

import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi, Secim } from "@/components/ui";
import { hesapKaydetEylemi, kasaHareketEylemi, virmanEylemi } from "./eylemler";

const bugun = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
};

export function HesapFormu() {
  return (
    <IslemFormu eylem={hesapKaydetEylemi} sifirla className="space-y-3">
      {({ hatalar }) => (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Alan etiket="Tip" ad="tip">
              <Secim id="tip" name="tip" defaultValue="banka">
                <option value="kasa">Kasa</option>
                <option value="banka">Banka</option>
                <option value="pos">POS (kredi kartı)</option>
              </Secim>
            </Alan>
            <Alan etiket="Hesap adı" ad="ad" hata={hatalar.ad}>
              <Girdi id="ad" name="ad" />
            </Alan>
            <Alan etiket="Banka" ad="bankaAdi">
              <Girdi id="bankaAdi" name="bankaAdi" />
            </Alan>
            <Alan etiket="Açılış bakiyesi (₺)" ad="acilisBakiyesi" hata={hatalar.acilisBakiyesi}>
              <Girdi id="acilisBakiyesi" name="acilisBakiyesi" inputMode="decimal" />
            </Alan>
          </div>
          <Alan etiket="IBAN" ad="iban" hata={hatalar.iban}>
            <Girdi id="iban" name="iban" placeholder="TR.." />
          </Alan>
          <GonderDugmesi>Hesap ekle</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function HareketFormu({ hesaplar }: { hesaplar: { id: string; ad: string }[] }) {
  return (
    <IslemFormu eylem={kasaHareketEylemi} sifirla className="space-y-3">
      {({ hatalar }) => (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Alan etiket="Hesap" ad="hesapId" hata={hatalar.hesapId}>
              <Secim id="hesapId" name="hesapId">
                {hesaplar.map((h) => <option key={h.id} value={h.id}>{h.ad}</option>)}
              </Secim>
            </Alan>
            <Alan etiket="Yön" ad="yon">
              <Secim id="yon" name="yon">
                <option value="giris">Giriş (+)</option>
                <option value="cikis">Çıkış / gider (−)</option>
              </Secim>
            </Alan>
            <Alan etiket="Tutar (₺)" ad="tutar" hata={hatalar.tutar}>
              <Girdi id="tutar" name="tutar" inputMode="decimal" />
            </Alan>
            <Alan etiket="Tarih" ad="tarih" hata={hatalar.tarih}>
              <Girdi id="tarih" name="tarih" defaultValue={bugun()} />
            </Alan>
          </div>
          <Alan etiket="Açıklama" ad="aciklama" hata={hatalar.aciklama}>
            <Girdi id="aciklama" name="aciklama" placeholder="Ör. kira, elektrik, avans…" />
          </Alan>
          <GonderDugmesi>Kaydet</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function VirmanFormu({ hesaplar }: { hesaplar: { id: string; ad: string }[] }) {
  return (
    <IslemFormu eylem={virmanEylemi} sifirla className="space-y-3">
      {({ hatalar }) => (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Alan etiket="Kaynak" ad="kaynakId">
              <Secim id="kaynakId" name="kaynakId">
                {hesaplar.map((h) => <option key={h.id} value={h.id}>{h.ad}</option>)}
              </Secim>
            </Alan>
            <Alan etiket="Hedef" ad="hedefId" hata={hatalar.hedefId}>
              <Secim id="hedefId" name="hedefId" defaultValue={hesaplar[1]?.id}>
                {hesaplar.map((h) => <option key={h.id} value={h.id}>{h.ad}</option>)}
              </Secim>
            </Alan>
            <Alan etiket="Tutar (₺)" ad="tutar" hata={hatalar.tutar}>
              <Girdi id="tutar" name="tutar" inputMode="decimal" />
            </Alan>
            <Alan etiket="Tarih" ad="tarih" hata={hatalar.tarih}>
              <Girdi id="tarih" name="tarih" defaultValue={bugun()} />
            </Alan>
          </div>
          <GonderDugmesi>Virman yap</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
