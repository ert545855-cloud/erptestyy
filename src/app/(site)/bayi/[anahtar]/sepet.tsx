"use client";

import { useMemo, useState, useTransition } from "react";
import { Minus, Package, Plus, ShoppingCart, X } from "lucide-react";
import { bayiSiparisEylemi } from "./eylemler";

type Urun = { id: string; ad: string; stokKodu: string; gorselUrl: string | null; birim: string; kdvOrani: number; listeKurus: number; netKurus: number; stok: number | null; durum: "var" | "az" | "yok" };

const tl = (k: number) => (k / 100).toLocaleString("tr-TR", { style: "currency", currency: "TRY" });
const DURUM = { var: ["Stokta", "text-success"], az: ["Az kaldı", "text-warning"], yok: ["Stokta yok", "text-muted-foreground"] } as const;

export function BayiKatalog({ anahtar, urunler, iskonto, minKurus }: { anahtar: string; urunler: Urun[]; iskonto: number; minKurus: number }) {
  const [sepet, setSepet] = useState<Record<string, number>>({});
  const [not, setNot] = useState("");
  const [acik, setAcik] = useState(false);
  const [sonuc, setSonuc] = useState<{ ok: boolean; mesaj: string } | null>(null);
  const [bekliyor, baslat] = useTransition();
  const harita = useMemo(() => new Map(urunler.map((u) => [u.id, u])), [urunler]);
  const kalemler = Object.entries(sepet).filter(([, m]) => m > 0);
  const net = kalemler.reduce((t, [id, m]) => t + (harita.get(id)?.netKurus ?? 0) * m, 0);
  const kdvli = kalemler.reduce((t, [id, m]) => {
    const u = harita.get(id);
    return t + (u ? u.netKurus * m * (1 + u.kdvOrani / 100) : 0);
  }, 0);
  const ayarla = (id: string, m: number) => setSepet((s) => ({ ...s, [id]: Math.max(0, Math.min(100_000, Math.round(m))) }));

  function gonder() {
    baslat(async () => {
      const r = await bayiSiparisEylemi(anahtar, { kalemler: kalemler.map(([urunId, miktar]) => ({ urunId, miktar })), not: not || undefined });
      setSonuc(r);
      if (r.ok) {
        setSepet({});
        setNot("");
        setAcik(false);
      }
    });
  }

  return (
    <>
      {sonuc && (
        <div role="status" className={`mb-4 flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${sonuc.ok ? "border-success/40 bg-success/10" : "border-destructive/40 bg-destructive/10 text-destructive"}`}>
          {sonuc.mesaj}
          <button type="button" aria-label="Kapat" onClick={() => setSonuc(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 pb-24 sm:grid-cols-3 lg:grid-cols-4">
        {urunler.map((u) => {
          const m = sepet[u.id] ?? 0;
          return (
            <div key={u.id} className="flex flex-col rounded-xl border bg-card p-3 text-sm">
              <div className="mb-2 grid aspect-square place-items-center overflow-hidden rounded-lg bg-muted/40">
                {u.gorselUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={u.gorselUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <Package className="h-8 w-8 text-muted-foreground/50" />
                )}
              </div>
              <div className="line-clamp-2 font-medium">{u.ad}</div>
              <div className="text-xs text-muted-foreground">{u.stokKodu}</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-semibold tabular-nums">{tl(u.netKurus)}</span>
                {iskonto > 0 && <span className="text-xs text-muted-foreground line-through tabular-nums">{tl(u.listeKurus)}</span>}
              </div>
              <div className="text-[11px] text-muted-foreground">
                + %{u.kdvOrani} KDV · <span className={DURUM[u.durum][1]}>{u.stok !== null ? `${u.stok.toLocaleString("tr-TR")} ${u.birim}` : DURUM[u.durum][0]}</span>
              </div>
              <div className="mt-auto pt-2">
                {m === 0 ? (
                  <button type="button" onClick={() => ayarla(u.id, 1)} className="h-9 w-full rounded-md border text-sm hover:bg-muted">
                    Sepete ekle
                  </button>
                ) : (
                  <div className="flex h-9 items-center justify-between rounded-md border">
                    <button type="button" aria-label="Azalt" onClick={() => ayarla(u.id, m - 1)} className="grid h-full w-9 place-items-center">
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      aria-label={`${u.ad} miktarı`}
                      inputMode="numeric"
                      className="w-14 bg-transparent text-center tabular-nums"
                      value={m}
                      onChange={(e) => ayarla(u.id, Number(e.target.value) || 0)}
                    />
                    <button type="button" aria-label="Artır" onClick={() => ayarla(u.id, m + 1)} className="grid h-full w-9 place-items-center">
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {urunler.length === 0 && <p className="col-span-full py-10 text-center text-sm text-muted-foreground">Ürün bulunamadı.</p>}
      </div>

      {kalemler.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 p-3 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <button type="button" onClick={() => setAcik((a) => !a)} className="flex items-center gap-2 text-sm">
              <ShoppingCart className="h-5 w-5" />
              <span>
                {kalemler.length} ürün · <b className="tabular-nums">{tl(Math.round(kdvli))}</b> <span className="text-xs text-muted-foreground">KDV dahil</span>
              </span>
            </button>
            <button type="button" onClick={() => setAcik(true)} className="h-10 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">
              Siparişi tamamla
            </button>
          </div>
          {acik && (
            <div className="mx-auto mt-3 max-w-5xl space-y-3 border-t pt-3">
              <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">
                {kalemler.map(([id, m]) => {
                  const u = harita.get(id)!;
                  return (
                    <li key={id} className="flex justify-between gap-2">
                      <span className="truncate">
                        {u.ad} × {m}
                      </span>
                      <span className="tabular-nums">{tl(u.netKurus * m)}</span>
                    </li>
                  );
                })}
              </ul>
              <div className="flex justify-between text-sm">
                <span>Ara toplam (KDV hariç)</span>
                <b className="tabular-nums">{tl(net)}</b>
              </div>
              {minKurus > 0 && kdvli < minKurus && <p className="text-xs text-destructive">En az sipariş tutarı {tl(minKurus)} (KDV dahil).</p>}
              <textarea value={not} onChange={(e) => setNot(e.target.value)} maxLength={500} rows={2} placeholder="Sipariş notu (teslimat, sevk adresi…)" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              <button
                type="button"
                disabled={bekliyor || (minKurus > 0 && kdvli < minKurus)}
                onClick={gonder}
                className="h-11 w-full rounded-md bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                {bekliyor ? "Gönderiliyor…" : "Siparişi gönder"}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
