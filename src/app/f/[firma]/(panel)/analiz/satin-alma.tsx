"use client";

import { useMemo, useState } from "react";
import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Rozet } from "@/components/ui";
import { satinAlmaEylemi } from "./eylemler";

type Satir = {
  urunId: string;
  ad: string;
  stokKodu: string;
  stok: number;
  gunlukHiz: number;
  kalanGun: number | null;
  oneri: number;
  durum: "tukendi" | "kritik" | "yakin" | "iyi";
  alisFiyatiKurus: number;
  tedarikciId: string | null;
};

const DURUM = {
  tukendi: ["Tükendi", "tehlike"],
  kritik: ["Kritik", "tehlike"],
  yakin: ["Yaklaşıyor", "uyari"],
  iyi: ["Yeterli", "basari"],
} as const;

const tl = (k: number) => (k / 100).toLocaleString("tr-TR", { style: "currency", currency: "TRY" });

/** Stok tahmini tablosu: önerilen miktarlar düzenlenip tedarikçi başına taslak alış siparişine çevrilir */
export function SatinAlmaTablosu({ satirlar, tedarikciler }: { satirlar: Satir[]; tedarikciler: { id: string; unvan: string }[] }) {
  const [secim, setSecim] = useState<Record<string, { sec: boolean; miktar: number; tedarikciId: string }>>(() =>
    Object.fromEntries(satirlar.map((s) => [s.urunId, { sec: s.oneri > 0 && s.durum !== "iyi", miktar: s.oneri, tedarikciId: s.tedarikciId ?? "" }])),
  );
  const [hepsi, setHepsi] = useState(false);
  const gorunen = hepsi ? satirlar : satirlar.filter((s) => s.durum !== "iyi");
  const secilen = useMemo(() => satirlar.filter((s) => secim[s.urunId]?.sec && secim[s.urunId]!.miktar > 0), [satirlar, secim]);
  const tutar = secilen.reduce((t, s) => t + s.alisFiyatiKurus * secim[s.urunId]!.miktar, 0);
  const eksikTedarikci = secilen.filter((s) => !secim[s.urunId]!.tedarikciId).length;
  const guncelle = (id: string, d: Partial<{ sec: boolean; miktar: number; tedarikciId: string }>) => setSecim((o) => ({ ...o, [id]: { ...o[id]!, ...d } }));

  if (satirlar.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Son dönemde satılan ya da kritik seviyenin altına düşen ürün yok.</p>;

  return (
    <IslemFormu eylem={satinAlmaEylemi} className="space-y-3">
      {() => (
        <>
          <input
            type="hidden"
            name="kalemler"
            value={JSON.stringify(secilen.map((s) => ({ urunId: s.urunId, tedarikciId: secim[s.urunId]!.tedarikciId, miktar: secim[s.urunId]!.miktar })))}
          />
          {satirlar.some((s) => s.durum === "iyi") && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={hepsi} onChange={(e) => setHepsi(e.target.checked)} />
              Stoğu yeterli {satirlar.filter((s) => s.durum === "iyi").length} ürünü de göster
            </label>
          )}
          <div className="relative w-full overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="w-8 p-2" />
                  <th className="p-2">Ürün</th>
                  <th className="p-2 text-right">Stok</th>
                  <th className="p-2 text-right">Günlük satış</th>
                  <th className="p-2 text-right">Kalan gün</th>
                  <th className="p-2">Durum</th>
                  <th className="p-2 text-right">Sipariş</th>
                  <th className="p-2">Tedarikçi</th>
                </tr>
              </thead>
              <tbody>
                {gorunen.map((s) => {
                  const v = secim[s.urunId]!;
                  const [etiket, tur] = DURUM[s.durum];
                  return (
                    <tr key={s.urunId} className="border-t">
                      <td className="p-2">
                        <input type="checkbox" aria-label={`${s.ad} seç`} checked={v.sec} onChange={(e) => guncelle(s.urunId, { sec: e.target.checked })} />
                      </td>
                      <td className="p-2">
                        <div className="font-medium">{s.ad}</div>
                        <div className="text-xs text-muted-foreground">{s.stokKodu}</div>
                      </td>
                      <td className="p-2 text-right tabular-nums">{s.stok.toLocaleString("tr-TR")}</td>
                      <td className="p-2 text-right tabular-nums">{s.gunlukHiz.toLocaleString("tr-TR")}</td>
                      <td className="p-2 text-right tabular-nums">{s.kalanGun === null ? "—" : s.kalanGun}</td>
                      <td className="p-2">
                        <Rozet tur={tur}>{etiket}</Rozet>
                      </td>
                      <td className="p-2 text-right">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          inputMode="numeric"
                          aria-label={`${s.ad} sipariş miktarı`}
                          className="h-8 w-20 rounded-md border bg-background px-2 text-right tabular-nums"
                          value={v.miktar}
                          onChange={(e) => guncelle(s.urunId, { miktar: Math.max(0, Number(e.target.value) || 0) })}
                        />
                      </td>
                      <td className="p-2">
                        <select
                          aria-label={`${s.ad} tedarikçisi`}
                          className="h-8 max-w-48 rounded-md border bg-background px-2"
                          value={v.tedarikciId}
                          onChange={(e) => guncelle(s.urunId, { tedarikciId: e.target.value })}
                        >
                          <option value="">Seçin…</option>
                          {tedarikciler.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.unvan}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">
              {secilen.length} ürün · tahmini {tl(tutar)} (KDV hariç, son alış fiyatıyla)
              {eksikTedarikci > 0 && <span className="text-destructive"> · {eksikTedarikci} üründe tedarikçi seçilmedi</span>}
            </span>
            <GonderDugmesi disabled={secilen.length === 0 || eksikTedarikci > 0} bekleme="Oluşturuluyor…">
              Taslak alış siparişi oluştur
            </GonderDugmesi>
          </div>
        </>
      )}
    </IslemFormu>
  );
}
