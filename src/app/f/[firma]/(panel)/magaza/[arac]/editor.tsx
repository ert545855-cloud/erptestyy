"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Vitrin } from "@/app/vitrin/[firma]/vitrin";
import type { Magaza } from "@/modules/magaza/katalog";
import { tasarimYayinla } from "./actions";

type Kart = React.ComponentProps<typeof Vitrin>["urunler"];
export function Editor({
  m,
  urunler,
  slug,
}: {
  m: Magaza;
  urunler: Kart;
  slug: string;
}) {
  const [tas, setTas] = useState({
    logo: m.tasarim?.logo ?? "",
    kapak: m.tasarim?.kapak ?? "",
    koleksiyonlar: [
      ...new Set([
        ...(m.tasarim?.koleksiyonlar ?? []),
        ...urunler.map((u) => u.koleksiyon ?? "Diğer"),
      ]),
    ].filter((k) => urunler.some((u) => u.koleksiyon === k)),
  });
  const [hazir, setHazir] = useState(false);
  useEffect(() => setHazir(true), []);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [mesaj, setMesaj] = useState("");
  const [bekle, setBekle] = useState(false);
  const [mobil, setMobil] = useState(true);
  async function yukle(key: "logo" | "kapak", f?: File) {
    if (!f) return;
    if (
      !["image/jpeg", "image/webp", "image/png"].includes(f.type) ||
      f.size > 345000
    ) {
      setMesaj("En fazla 345 KB boyutunda JPG, PNG veya WebP seçin.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () =>
      setTas((t) => ({ ...t, [key]: String(reader.result) }));
    reader.readAsDataURL(f);
  }
  return (
    <div className="space-y-4">
      <div className="isletme-kart">
        <div className="flex flex-wrap gap-4">
          {(["logo", "kapak"] as const).map((key) => (
            <label key={key}>
              {key === "logo" ? "Mağaza logosu" : "Kapak görseli"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => yukle(key, e.target.files?.[0])}
              />
              {tas[key] && (
                <button
                  type="button"
                  onClick={() => setTas({ ...tas, [key]: "" })}
                >
                  Görseli kaldır
                </button>
              )}
            </label>
          ))}
        </div>
        <h2>Koleksiyon sırası</h2>
        {tas.koleksiyonlar.map((k, i) => (
          <div className="flex items-center gap-2" key={k}>
            {k}
            {[-1, 1].map((d) => (
              <button
                key={d}
                disabled={i + d < 0 || i + d >= tas.koleksiyonlar.length}
                aria-label={k + (d < 0 ? " yukarı" : " aşağı")}
                onClick={() => {
                  const arr = [...tas.koleksiyonlar];
                  arr[i] = arr[i + d]!;
                  arr[i + d] = k;
                  setTas({ ...tas, koleksiyonlar: arr });
                }}
              >
                {d < 0 ? "↑" : "↓"}
              </button>
            ))}
          </div>
        ))}
        <button
          disabled={bekle}
          onClick={async () => {
            setBekle(true);
            try {
              await tasarimYayinla(tas);
              setMesaj("Vitrin tasarımı kaydedildi.");
            } catch {
              setMesaj("Tasarım kaydedilemedi.");
            } finally {
              setBekle(false);
            }
          }}
        >
          Tasarımı yayınla
        </button>
        <p role="status">{mesaj}</p>
      </div>
      <div className="flex items-center justify-between">
        <h2>Vitrin önizlemesi</h2>
        <button onClick={() => setMobil(!mobil)}>
          {mobil ? "Geniş ekranda göster" : "Telefonda göster"}
        </button>
      </div>
      {hazir && <iframe
        title="Vitrin önizlemesi"
        srcDoc="<!doctype html><html lang='tr'><head><meta name='viewport' content='width=device-width, initial-scale=1'></head><body></body></html>"
        className="mx-auto block h-[640px] w-full rounded-xl border"
        style={{ maxWidth: mobil ? 390 : undefined }}
        onLoad={(e) => {
          const doc = e.currentTarget.contentDocument;
          if (!doc) return;
          document
            .querySelectorAll("link[rel=stylesheet],style")
            .forEach((el) => doc.head.append(el.cloneNode(true)));
          setBody(doc.body);
        }}
      />}
      {body &&
        createPortal(
          <Vitrin
            m={{ ...m, tasarim: tas }}
            urunler={urunler}
            slug={slug}
            kart={false}
            ornekGorseller={{}}
          />,
          body,
        )}
    </div>
  );
}
