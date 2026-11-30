"use client";

import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Dugme, Girdi, Secim } from "@/components/ui";
import { kanalIslemEylemi, kanalKaydetEylemi } from "./eylemler";

export type KimlikAlaniUi = { ad: string; etiket: string; tip: "metin" | "gizli"; ipucu?: string; acik?: boolean; istegeBagli?: boolean };

type Mevcut = {
  ad: string;
  depoId: string | null;
  stokGonder: boolean;
  fiyatGonder: boolean;
  siparisAl: boolean;
  siparisBelgeTuru: string;
  /** Yalnız açık (gizli olmayan) kimlik alanlarının kayıtlı değerleri */
  kimlik: Record<string, string>;
} | null;

export function MagazaFormu({
  platform,
  kanalAdi,
  alanlar,
  yardim,
  fiyatGonderir,
  mevcut,
  depolar,
}: {
  platform: string;
  kanalAdi: string;
  alanlar: KimlikAlaniUi[];
  yardim: string[];
  fiyatGonderir: boolean;
  mevcut: Mevcut;
  depolar: { id: string; ad: string }[];
}) {
  return (
    <IslemFormu eylem={kanalKaydetEylemi} className="space-y-4">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="platform" value={platform} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Alan etiket="Görünen ad" hata={hatalar.ad?.[0]}>
              <Girdi name="ad" required defaultValue={mevcut?.ad ?? `${kanalAdi} mağazam`} />
            </Alan>
            {alanlar.map((a) => {
              const kayitli = !!mevcut && !a.acik;
              return (
                <Alan key={a.ad} etiket={a.etiket} hata={hatalar[a.ad]?.[0]}>
                  <Girdi
                    name={a.ad}
                    type={a.tip === "gizli" ? "password" : "text"}
                    autoComplete="off"
                    spellCheck={false}
                    defaultValue={a.acik ? (mevcut?.kimlik[a.ad] ?? "") : ""}
                    placeholder={kayitli ? "Kayıtlı · değiştirmek için girin" : a.ipucu}
                    required={!a.istegeBagli && !kayitli}
                  />
                </Alan>
              );
            })}
          </div>
          <details className="rounded-xl border p-3 text-sm" open={!mevcut}>
            <summary className="cursor-pointer font-medium">Bilgiler nereden alınır?</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
              {yardim.map((y) => (
                <li key={y}>{y}</li>
              ))}
              <li>Anahtarlar şifrelenerek saklanır; kaydetmeden önce bağlantı denenir.</li>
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
                <b>Siparişleri al</b> — {kanalAdi} siparişleri müşterisiyle (cari) birlikte ERP'ye gelir
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input type="checkbox" name="stokGonder" defaultChecked={mevcut?.stokGonder ?? true} className="mt-1" />
              <span>
                <b>Stoğu gönder</b> — ERP'deki stok değiştikçe {kanalAdi}'daki stok güncellenir (ERP esastır)
              </span>
            </label>
            {fiyatGonderir && (
              <label className="flex items-start gap-2">
                <input type="checkbox" name="fiyatGonder" defaultChecked={mevcut?.fiyatGonder ?? false} className="mt-1" />
                <span>
                  <b>Fiyatı gönder</b> — ERP'deki KDV dahil satış fiyatı {kanalAdi}'daki satış fiyatı olur
                </span>
              </label>
            )}
          </fieldset>
          <GonderDugmesi bekleme="Bağlantı deneniyor…">{mevcut ? "Kaydet" : "Bağlan"}</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

/** Mağaza işlem düğmeleri: basılan düğme gizli alana yazılır */
export function MagazaIslemleri({ platform, aktif }: { platform: string; aktif: boolean }) {
  const islem = useRef<HTMLInputElement>(null);
  const sec = (d: string) => () => islem.current && (islem.current.value = d);
  return (
    <div className="space-y-4">
      <IslemFormu eylem={kanalIslemEylemi} className="flex flex-wrap gap-2">
        {() => (
          <>
            <input type="hidden" name="platform" value={platform} />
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

export function UrunAktarFormu({ platform }: { platform: string }) {
  return (
    <IslemFormu eylem={kanalIslemEylemi} className="space-y-2">
      {() => (
        <>
          <input type="hidden" name="platform" value={platform} />
          <input type="hidden" name="islem" value="urun_aktar" />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="acilisStogu" className="mt-1" />
            <span>Yeni açılan ürünlere kanaldaki stok miktarını açılış stoğu olarak gir</span>
          </label>
          <GonderDugmesi boyut="kucuk" bekleme="Ürünler aktarılıyor… (büyük mağazalarda birkaç dakika sürebilir)">
            Ürünleri aktar ve eşleştir
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function GecmisAlFormu({ platform }: { platform: string }) {
  return (
    <IslemFormu eylem={kanalIslemEylemi} className="flex flex-wrap items-end gap-2">
      {() => (
        <>
          <input type="hidden" name="platform" value={platform} />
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

export function YenidenDene({ platform, id }: { platform: string; id: string }) {
  return (
    <IslemFormu eylem={kanalIslemEylemi}>
      {() => (
        <>
          <input type="hidden" name="platform" value={platform} />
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
