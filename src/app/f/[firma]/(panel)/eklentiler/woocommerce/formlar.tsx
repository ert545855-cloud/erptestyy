"use client";

import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Dugme, Girdi, Secim } from "@/components/ui";
import { magazaIslemEylemi, magazaKaydetEylemi } from "./eylemler";

type Mevcut = {
  ad: string;
  siteUrl: string;
  depoId: string | null;
  stokGonder: boolean;
  fiyatGonder: boolean;
  siparisAl: boolean;
  siparisBelgeTuru: string;
} | null;

export function MagazaFormu({ mevcut, depolar }: { mevcut: Mevcut; depolar: { id: string; ad: string }[] }) {
  return (
    <IslemFormu eylem={magazaKaydetEylemi} className="space-y-4">
      {({ hatalar }) => (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Alan etiket="Mağaza adı" hata={hatalar.ad?.[0]}>
              <Girdi name="ad" required defaultValue={mevcut?.ad ?? ""} placeholder="Web mağazası" />
            </Alan>
            <Alan etiket="Mağaza adresi" hata={hatalar.siteUrl?.[0]}>
              <Girdi name="siteUrl" required defaultValue={mevcut?.siteUrl ?? ""} placeholder="https://magazam.com" inputMode="url" />
            </Alan>
            <Alan etiket="Tüketici anahtarı (Consumer key)" hata={hatalar.anahtar?.[0]}>
              <Girdi name="anahtar" autoComplete="off" placeholder={mevcut ? "Değiştirmek için girin" : "ck_…"} required={!mevcut} />
            </Alan>
            <Alan etiket="Tüketici gizli anahtarı (Consumer secret)" hata={hatalar.gizli?.[0]}>
              <Girdi name="gizli" type="password" autoComplete="off" placeholder={mevcut ? "Değiştirmek için girin" : "cs_…"} required={!mevcut} />
            </Alan>
          </div>
          <details className="rounded-xl border p-3 text-sm" open={!mevcut}>
            <summary className="cursor-pointer font-medium">Anahtar nasıl alınır?</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
              <li>WordPress yönetim panelinde WooCommerce → Ayarlar → Gelişmiş → REST API'ye girin.</li>
              <li>"Anahtar ekle"ye basın; açıklama "ERP", yetki <b>Okuma/Yazma</b> seçin.</li>
              <li>Oluşan ck_… ve cs_… anahtarlarını buraya yapıştırın. Anahtarlar şifrelenerek saklanır.</li>
            </ol>
          </details>
          <div className="grid gap-3 sm:grid-cols-2">
            <Alan etiket="Stok hangi depodan?" aciklama="Boşsa tüm depoların toplamı gönderilir.">
              <Secim name="depoId" defaultValue={mevcut?.depoId ?? ""}>
                <option value="">Tüm depolar</option>
                {depolar.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.ad}
                  </option>
                ))}
              </Secim>
            </Alan>
            <Alan etiket="Gelen sipariş nasıl kaydedilsin?">
              <Secim name="siparisBelgeTuru" defaultValue={mevcut?.siparisBelgeTuru ?? "siparis"}>
                <option value="siparis">Satış siparişi (stok sonra faturayla düşer)</option>
                <option value="fatura">Satış faturası (stok hemen düşer)</option>
              </Secim>
            </Alan>
          </div>
          <fieldset className="space-y-2 text-sm">
            <label className="flex items-start gap-2">
              <input type="checkbox" name="siparisAl" defaultChecked={mevcut?.siparisAl ?? true} className="mt-1" />
              <span>
                <b>Siparişleri al</b> — mağaza siparişleri müşterisiyle (cari) birlikte ERP'ye gelir
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input type="checkbox" name="stokGonder" defaultChecked={mevcut?.stokGonder ?? true} className="mt-1" />
              <span>
                <b>Stoğu gönder</b> — ERP'deki stok değiştikçe mağazadaki stok güncellenir (ERP esastır)
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input type="checkbox" name="fiyatGonder" defaultChecked={mevcut?.fiyatGonder ?? false} className="mt-1" />
              <span>
                <b>Fiyatı gönder</b> — ERP'deki KDV dahil satış fiyatı mağazanın normal fiyatı olur
              </span>
            </label>
          </fieldset>
          <GonderDugmesi bekleme="Bağlantı deneniyor…">{mevcut ? "Kaydet" : "Bağlan"}</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

/** Mağaza işlem düğmeleri: basılan düğme gizli alana yazılır */
export function MagazaIslemleri({ aktif }: { aktif: boolean }) {
  const islem = useRef<HTMLInputElement>(null);
  const sec = (d: string) => () => islem.current && (islem.current.value = d);
  return (
    <div className="space-y-4">
      <IslemFormu eylem={magazaIslemEylemi} className="flex flex-wrap gap-2">
        {() => (
          <>
            <input ref={islem} type="hidden" name="islem" defaultValue="test" />
            <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Deneniyor…" onClick={sec("test")}>
              Bağlantıyı dene
            </GonderDugmesi>
            <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Alınıyor…" onClick={sec("siparis_al")}>
              Siparişleri şimdi al
            </GonderDugmesi>
            <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Gönderiliyor…" onClick={sec("stok_gonder")}>
              Stok/fiyatı şimdi gönder
            </GonderDugmesi>
            <GonderDugmesi boyut="kucuk" tur="hayalet" bekleme="…" onClick={sec(aktif ? "kapat" : "ac")}>
              {aktif ? "Senkronu durdur" : "Senkronu başlat"}
            </GonderDugmesi>
          </>
        )}
      </IslemFormu>
    </div>
  );
}

export function UrunAktarFormu() {
  return (
    <IslemFormu eylem={magazaIslemEylemi} className="space-y-2">
      {() => (
        <>
          <input type="hidden" name="islem" value="urun_aktar" />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="acilisStogu" className="mt-1" />
            <span>Yeni açılan ürünlere mağazadaki stok miktarını açılış stoğu olarak gir</span>
          </label>
          <GonderDugmesi boyut="kucuk" bekleme="Ürünler aktarılıyor… (büyük mağazalarda birkaç dakika sürebilir)">
            Ürünleri mağazadan aktar
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function GecmisAlFormu() {
  return (
    <IslemFormu eylem={magazaIslemEylemi} className="flex flex-wrap items-end gap-2">
      {() => (
        <>
          <input type="hidden" name="islem" value="gecmis_al" />
          <Alan etiket="Geçmiş siparişler (gün)">
            <Girdi name="gun" inputMode="numeric" defaultValue="30" className="w-24" />
          </Alan>
          <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Alınıyor…">
            Geçmişi al
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function YenidenDene({ id }: { id: string }) {
  return (
    <IslemFormu eylem={magazaIslemEylemi}>
      {() => (
        <>
          <input type="hidden" name="islem" value="yeniden_dene" />
          <input type="hidden" name="siparisId" value={id} />
          <GonderDugmesi boyut="kucuk" tur="hayalet" bekleme="…">
            Yeniden dene
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function Kopyala({ metin, etiket }: { metin: string; etiket: string }) {
  const [oldu, setOldu] = useState(false);
  return (
    <div>
      <p className="mb-1 text-xs text-muted-foreground">{etiket}</p>
      <div className="flex gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg border bg-background/40 px-3 py-2 text-xs">{metin}</code>
        <Dugme
          type="button"
          tur="cerceve"
          boyut="kucuk"
          aria-label={`${etiket} kopyala`}
          onClick={async () => {
            await navigator.clipboard.writeText(metin);
            setOldu(true);
            setTimeout(() => setOldu(false), 1500);
          }}
        >
          {oldu ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </Dugme>
      </div>
    </div>
  );
}
