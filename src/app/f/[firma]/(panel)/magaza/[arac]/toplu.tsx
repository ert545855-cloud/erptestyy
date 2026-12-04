"use client";
import { useEffect, useState } from "react";
import { tl } from "@/lib/para";
import { topluFiyat } from "./actions";
type Urun = { id: string; ad: string; fiyat: number; maliyet: number | null };
export function Toplu({
  urunler,
  kimlik,
}: {
  urunler: Urun[];
  kimlik: string;
}) {
  const [ara, filtre] = useState(""),
    [eksik, eksikSec] = useState(false),
    [idler, sec] = useState<string[]>([]),
    [oran, degistir] = useState(""),
    [onay, goster] = useState(false),
    [mesaj, bildir] = useState(""),
    [bekle, calis] = useState(false);
  const key = "fiyat-gorunum:" + kimlik;
  const [favori, favoriSec] = useState<{ ara: string; eksik: boolean } | null>(
    null,
  );
  useEffect(() => {
    try {
      favoriSec(JSON.parse(localStorage.getItem(key) ?? "null"));
    } catch {}
  }, [key]);
  const liste = urunler.filter(
    (u) =>
      u.ad.toLocaleLowerCase("tr").includes(ara.toLocaleLowerCase("tr")) &&
      (!eksik || u.maliyet === null),
  );
  const secili = liste
    .filter((u) => idler.includes(u.id))
    .map((u) => ({
      ...u,
      yeni: Math.round(u.fiyat * (1 + Number(oran) / 100)),
    }));
  const uygun =
    !!oran.trim() &&
    Number.isFinite(Number(oran)) &&
    secili.length > 0 &&
    secili.length <= 5000 &&
    secili.every((x) => x.yeni > 0 && x.yeni <= 2147483647);
  return (
    <details className="isletme-kart">
      <summary>Toplu ERP satış fiyatı güncelle</summary>
      <fieldset disabled={bekle} onChange={() => goster(false)}>
        <label>
          Ürün filtresi
          <input value={ara} onChange={(e) => filtre(e.target.value)} />
        </label>
        <label>
          <input
            type="checkbox"
            checked={eksik}
            onChange={(e) => eksikSec(e.target.checked)}
          />
          Maliyeti eksik ürünler
        </label>
        <button
          onClick={() => {
            localStorage.setItem(key, JSON.stringify({ ara, eksik }));
            favoriSec({ ara, eksik });
            bildir("Fiyat filtresi bu tarayıcıya kaydedildi.");
          }}
        >
          Fiyat filtresini kaydet
        </button>
        {favori && (
          <button
            onClick={() => {
              filtre(favori.ara);
              eksikSec(favori.eksik);
              sec([]);
              goster(false);
            }}
          >
            Kayıtlı fiyat filtresini aç
          </button>
        )}
        <button
          onClick={() => {
            sec(liste.map((x) => x.id));
            goster(false);
          }}
        >
          Filtredeki {liste.length} ürünü seç
        </button>
        <button
          onClick={() => {
            sec([]);
            goster(false);
          }}
        >
          Seçimi temizle
        </button>
        <div className="max-h-44 w-full overflow-auto">
          {liste.map((x) => (
            <label key={x.id} className="flex! flex-row items-center">
              <input
                type="checkbox"
                checked={idler.includes(x.id)}
                onChange={(e) =>
                  sec(
                    e.target.checked
                      ? [...idler, x.id]
                      : idler.filter((id) => id !== x.id),
                  )
                }
              />
              {x.ad} · {tl(x.fiyat)}
            </label>
          ))}
        </div>
        <label>
          Fiyat değişimi (%)
          <input
            type="number"
            step="any"
            value={oran}
            onChange={(e) => degistir(e.target.value)}
          />
        </label>
        <button disabled={!uygun} onClick={() => goster(true)}>
          Seçili {secili.length} ürünü önizle
        </button>
        {onay && uygun && (
          <div className="w-full">
            <p>
              Seçili {secili.length} ürün · Her üründen bir adet için toplam
              fark {tl(secili.reduce((a, x) => a + x.yeni - x.fiyat, 0))}
            </p>
            <ul className="max-h-48 overflow-auto">
              {secili.map((x) => (
                <li key={x.id}>
                  {x.ad} · {tl(x.fiyat)} → {tl(x.yeni)}
                </li>
              ))}
            </ul>
            <button
              onClick={async () => {
                calis(true);
                try {
                  const r = await topluFiyat(
                    secili.map((x) => ({
                      id: x.id,
                      eski: x.fiyat,
                      yeni: x.yeni,
                    })),
                  );
                  bildir(r.mesaj ?? "İşlem tamamlandı.");
                  goster(false);
                  if (r.ok) sec([]);
                } catch {
                  bildir("Bağlantı kesildi. Fiyatları kontrol edin.");
                } finally {
                  calis(false);
                }
              }}
            >
              Fiyatları onayla
            </button>
          </div>
        )}
      </fieldset>
      <p role="status">{mesaj}</p>
    </details>
  );
}
