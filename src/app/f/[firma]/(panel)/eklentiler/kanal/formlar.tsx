"use client";

import { tl } from "@/lib/para";
import { useRef, useState } from "react";
import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Girdi, Secim } from "@/components/ui";
import { trendyolOnizle, kanalIslemEylemi, kanalKaydetEylemi, kanalKesintiEylemi } from "./eylemler";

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
export function MagazaIslemleri({ platform, aktif, hakedis = false }: { platform: string; aktif: boolean; hakedis?: boolean }) {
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
            {platform === "swipeup" && (
              <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Yayınlanıyor…" onClick={sec("yayinla")}>
                ERP ürünlerini SwipeUp&apos;ta yayınla
              </GonderDugmesi>
            )}
            {hakedis && (
              <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Alınıyor…" onClick={sec("hakedis_al")}>
                Hakedişleri al
              </GonderDugmesi>
            )}
            <GonderDugmesi boyut="kucuk" tur="hayalet" bekleme="…" onClick={sec(aktif ? "kapat" : "ac")}>
              {aktif ? "Senkronu durdur" : "Senkronu başlat"}
            </GonderDugmesi>
          </>
        )}
      </IslemFormu>
    </div>
  );
}

function TrendyolOnizleme() {
  const [rows,setRows] = useState<{ad:string;sku:string;stok:number|null;fiyatKurus:number}[]>([]);
  const [mesaj,setMesaj] = useState("");
  const [busy,setBusy]=useState(false);
  return <div className="mb-3"><button type="button" disabled={busy} className="underline" onClick={async()=>{
    setBusy(true);
    try {
      const r=await trendyolOnizle();
      setRows(r.veri || []); setMesaj(r.ok ? (r.veri?.length ? "İlk 20 varyanta kadar gösterilir. Aktarım tüm kataloğu işler." : "Ürün bulunamadı.") : r.mesaj || "Bağlantı başarısız.");
    } catch { setMesaj("Önizleme alınamadı."); setRows([]); } finally {setBusy(false);}
  }}>{busy?"Ürünler okunuyor…":"Trendyol ürünlerini önizle"}</button><p role="status">{mesaj}</p>
    <ul className="divide-y">{rows.map((r,i)=><li key={i} className="py-2">{r.ad} · {r.sku} · {r.stok??"—"} adet · {tl(r.fiyatKurus)}</li>)}</ul></div>;
}

export function UrunAktarFormu({ platform }: { platform: string }) {
  return (
    <>{platform==="trendyol" && <TrendyolOnizleme/>}<IslemFormu eylem={kanalIslemEylemi} className="space-y-2">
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
    </IslemFormu></>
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

export { Kopyala } from "@/components/kopyala";

/** Komisyon, kargo, hizmet bedeli ve hakediş günü varsayımları */
export function KesintiFormu({
  platform,
  deger,
  hakedisVar,
}: {
  platform: string;
  deger: { komisyonYuzde: number; kargoKurus: number; hizmetKurus: number; hakedisGun: number };
  hakedisVar: boolean;
}) {
  const sayi = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  return (
    <IslemFormu eylem={kanalKesintiEylemi} className="space-y-3">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="platform" value={platform} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Alan etiket="Ortalama komisyon (%)" hata={hatalar.komisyonYuzde?.[0]}>
              <Girdi name="komisyonYuzde" inputMode="decimal" defaultValue={sayi(deger.komisyonYuzde)} />
            </Alan>
            <Alan etiket="Sipariş başı kargo (₺, KDV dahil)" hata={hatalar.kargo?.[0]}>
              <Girdi name="kargo" inputMode="decimal" defaultValue={sayi(deger.kargoKurus / 100)} />
            </Alan>
            <Alan etiket="Sipariş başı hizmet bedeli (₺)" hata={hatalar.hizmet?.[0]}>
              <Girdi name="hizmet" inputMode="decimal" defaultValue={sayi(deger.hizmetKurus / 100)} />
            </Alan>
            <Alan etiket="Ödeme kaç gün sonra (hakediş)" hata={hatalar.hakedisGun?.[0]}>
              <Girdi name="hakedisGun" inputMode="numeric" defaultValue={String(deger.hakedisGun)} />
            </Alan>
          </div>
          <p className="text-xs text-muted-foreground">
            {hakedisVar
              ? "Gerçek komisyon ve ödeme tarihi kanalın cari hesap ekstresinden 6 saatte bir alınır; bu değerler yalnız henüz kaydı gelmemiş siparişler için kullanılır."
              : "Bu kanal hakediş kaydı vermediği için net kâr ve nakit akışı bu değerlerden hesaplanır."}
          </p>
          <GonderDugmesi>Kaydet</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
