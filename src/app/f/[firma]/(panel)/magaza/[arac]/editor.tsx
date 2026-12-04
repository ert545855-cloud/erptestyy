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
  const [marka, setMarka] = useState({
    ad: m.ad,
    aciklama: m.aciklama,
    renk: m.renk,
  });
  const [hazir, setHazir] = useState(false);
  useEffect(() => setHazir(true), []);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [mesaj, setMesaj] = useState("");
  const [bekle, setBekle] = useState(false);
  const [mobil, setMobil] = useState(true);
  async function yukle(key: "logo" | "kapak", f?: File) {
    if (!f) return;
    setMesaj("");
    if (
      !["image/jpeg", "image/webp", "image/png"].includes(f.type) ||
      f.size > 20 * 1024 * 1024
    ) {
      setMesaj("En fazla 20 MB boyutunda JPG, PNG veya WebP seçin.");
      return;
    }
    if (f.size > 345000) {
      let bitmap: ImageBitmap | undefined;
      try {
        bitmap = await createImageBitmap(f);
        const canvas = document.createElement("canvas"),
          ctx = canvas.getContext("2d");
        if (!ctx) throw Error();
        let scale = Math.min(
          1,
          (key === "logo" ? 600 : 1600) / Math.max(bitmap.width, bitmap.height),
        );
        for (let i = 0; i < 8; i++, scale *= 0.75) {
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          const src = canvas.toDataURL("image/webp", 0.82);
          if (src.length < 460000) {
            setTas((t) => ({ ...t, [key]: src }));
            return;
          }
        }
        throw Error();
      } catch {
        setMesaj("Görsel okunamadı. Daha küçük bir JPG, PNG veya WebP seçin.");
      } finally {
        bitmap?.close();
      }
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setMesaj("Görsel okunamadı. Dosyayı yeniden seçin.");
    reader.onload = () =>
      setTas((t) => ({ ...t, [key]: String(reader.result) }));
    reader.readAsDataURL(f);
  }
  return (
    <div className="vitrin-editor">
      <section id="marka-ayarlari" className="vitrin-kontroller">
        <a
          className="mb-2 inline-block text-sm underline lg:hidden"
          href="#tasarim-onizleme"
        >
          Önizlemeye geç ↓
        </a>
        <div className="isletme-kart">
          <h2>Mağaza kimliği</h2>
          <label>
            Mağaza adı
            <input
              maxLength={100}
              value={marka.ad}
              onChange={(e) => setMarka({ ...marka, ad: e.target.value })}
            />
          </label>
          <label>
            Vitrin açıklaması
            <textarea
              className="rounded-lg border bg-background p-2"
              rows={3}
              maxLength={600}
              value={marka.aciklama}
              onChange={(e) => setMarka({ ...marka, aciklama: e.target.value })}
            />
          </label>
          <label>
            Marka rengi
            <input
              type="color"
              value={marka.renk}
              onChange={(e) => setMarka({ ...marka, renk: e.target.value })}
            />
          </label>
          <h2>Logo ve kapak</h2>
          <small>
            JPG, PNG veya WebP · En fazla 20 MB. Büyük görseller yüklenirken
            küçültülür.
          </small>
          <div className="grid gap-4">
            {(["logo", "kapak"] as const).map((key) => (
              <label key={key}>
                {key === "logo" ? "Mağaza logosu" : "Kapak görseli"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => yukle(key, e.target.files?.[0])}
                />
                {tas[key] && (
                  <img
                    className="max-h-20 rounded-md object-contain"
                    src={tas[key]}
                    alt={key === "kapak" ? "Seçilen kapak" : "Seçilen logo"}
                  />
                )}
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
            disabled={bekle || marka.ad.trim().length < 2}
            onClick={async () => {
              setBekle(true);
              try {
                await tasarimYayinla({ ...tas, ...marka });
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
      </section>
      <section id="tasarim-onizleme" className="vitrin-onizleme scroll-mt-20">
        <a className="p-3 text-sm underline lg:hidden" href="#marka-ayarlari">
          ↑ Ayarlara dön
        </a>
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <h2>Vitrin önizlemesi</h2>
          <button onClick={() => setMobil(!mobil)}>
            {mobil ? "Geniş ekranda göster" : "Telefonda göster"}
          </button>
        </div>
        {hazir && (
          <iframe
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
          />
        )}
        {body &&
          createPortal(
            <Vitrin
              m={{ ...m, ...marka, tasarim: tas }}
              urunler={urunler}
              slug={slug}
              kart={false}
              ornekGorseller={{}}
            />,
            body,
          )}
      </section>
    </div>
  );
}
