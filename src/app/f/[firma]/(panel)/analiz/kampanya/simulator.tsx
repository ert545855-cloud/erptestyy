"use client";
import { useState } from "react";
import { kampanyaHesapla, type Senaryo } from "@/modules/analiz/kampanya";
import { tl } from "@/lib/para";

export type Urun = {
  id: string;
  ad: string;
  kod: string;
  kdv: number;
  fiyat: number | string;
  maliyet: number | string | null;
  hedef: number;
};
type Kanal = {
  id: string;
  ad: string;
  komisyonYuzde: number;
  kargoKurus: number;
  hizmetKurus: number;
};
const alanlar: [keyof Senaryo, string][] = [
  ["fiyat", "Liste fiyatı (KDV dahil ₺)"],
  ["maliyet", "Birim alış maliyeti (KDV hariç ₺)"],
  ["kdv", "Ürün KDV oranı (%)"],
  ["indirim", "Kampanya indirimi (%)"],
  ["komisyon", "Brüt satıştan komisyon (%)"],
  ["kargo", "Birim kargo (₺)"],
  ["hizmet", "Birim hizmet bedeli (₺)"],
  ["reklam", "Birim reklam gideri (₺)"],
  ["giderKdv", "Giderlerin KDV oranı (%)"],
  ["hedef", "Hedef kâr marjı (%)"],
];
const bos = {
  fiyat: "",
  maliyet: "",
  kdv: "20",
  indirim: "0",
  komisyon: "0",
  kargo: "0",
  hizmet: "0",
  reklam: "0",
  giderKdv: "20",
  hedef: "20",
};
const para = (v: number | null) =>
  v === null ? "Ulaşılamıyor" : tl(Math.round(v * 100));
export function Simulator({
  urunler,
  kanallar,
}: {
  urunler: Urun[];
  kanallar: Kanal[];
}) {
  const [girdi, setGirdi] = useState(bos);
  const g = Object.fromEntries(
    alanlar.map(([key]) => [key, girdi[key].trim() ? Number(girdi[key]) : NaN]),
  ) as Senaryo;
  const sonuc = kampanyaHesapla(g);
  const alan = "mt-1 block w-full rounded-lg border bg-background p-2";
  return (
    <>
      <section className="space-y-4 rounded-2xl border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            ERP ürünü
            <select
              className={alan}
              defaultValue=""
              onChange={(e) => {
                const u = urunler.find((u) => u.id === e.target.value);
                setGirdi((v) => ({
                  ...v,
                  fiyat: u ? String(Number(u.fiyat) / 100) : "",
                  maliyet:
                    u?.maliyet != null ? String(Number(u.maliyet) / 100) : "",
                  kdv: String(u?.kdv ?? 20),
                  hedef: String(u?.hedef ?? 20),
                }));
              }}
            >
              <option value="">Elle fiyat ve maliyet gir</option>
              {urunler.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.kod} · {u.ad}
                </option>
              ))}
            </select>
          </label>
          <label>
            Satış kanalı
            <select
              className={alan}
              defaultValue=""
              onChange={(e) => {
                const kanal = kanallar.find((k) => k.id === e.target.value);
                setGirdi((v) => ({
                  ...v,
                  komisyon: String(kanal?.komisyonYuzde ?? 0),
                  kargo: String((kanal?.kargoKurus ?? 0) / 100),
                  hizmet: String((kanal?.hizmetKurus ?? 0) / 100),
                }));
              }}
            >
              <option value="">Manuel kesintiler</option>
              {kanallar.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.ad}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!urunler.length && (
          <p>
            Aramayla eşleşen ERP ürünü yok. Fiyat ve maliyeti elle
            girebilirsiniz.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          Komisyon, kargo, hizmet ve reklam tutarlarını gider KDV’si dahil
          girin. Sipariş giderlerini bir ürüne düşen payıyla hesaplayın.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {alanlar.map(([key, ad]) => (
            <label key={key} className="text-sm">
              {ad}
              <input
                type="number"
                min="0"
                step="any"
                value={girdi[key]}
                className={alan}
                onChange={(e) => setGirdi({ ...girdi, [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </section>
      <section
        aria-live="polite"
        className="rounded-2xl bg-slate-900 p-5 text-white"
      >
        <h2 className="mb-4 text-xl font-semibold">
          Birim başına tahmini sonuç
        </h2>
        {sonuc ? (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Liste fiyatında kâr", para(sonuc.liste.kar)],
                ["Kampanyada kâr", para(sonuc.kampanya.kar)],
                ["Başabaş satış fiyatı", para(sonuc.basabas)],
                ["Hedef marj için satış fiyatı", para(sonuc.hedefFiyat)],
              ].map(([ad, deger]) => (
                <div key={ad}>
                  <div className="text-sm text-slate-300">{ad}</div>
                  <strong className="text-xl">{deger}</strong>
                </div>
              ))}
            </div>
            <p className="mt-5">
              İndirimli satış {para(sonuc.kampanya.brut)} · Marj{" "}
              {sonuc.kampanya.marj === null
                ? "hesaplanamıyor"
                : "%" +
                  sonuc.kampanya.marj.toLocaleString("tr-TR", {
                    maximumFractionDigits: 2,
                  })}
            </p>
            <p className="mt-2 text-sm text-slate-300">
              Fiyat eşikleri KDV dahildir. Simülasyon ERP ve pazaryeri
              fiyatlarını değiştirmez.
            </p>
          </>
        ) : (
          <p>
            Geçerli bir satış fiyatı ve maliyet girin. Oranlar %0–100 arasında
            olmalıdır.
          </p>
        )}
      </section>
    </>
  );
}
