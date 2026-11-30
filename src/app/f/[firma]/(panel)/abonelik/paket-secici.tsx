"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { Dugme, Kart, Uyari } from "@/components/ui";
import { tl } from "@/lib/para";
import { kartGuncelleEylemi, odemeBaslatEylemi, paketDegistirEylemi } from "./eylemler";

/** iyzico'nun döndürdüğü checkoutFormContent (script) içeriğini güvenli biçimde çalıştırır */
function IyzicoFormu({ icerik, kapat }: { icerik: string; kapat: () => void }) {
  const kap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = kap.current;
    if (!el) return;
    el.innerHTML = '<div id="iyzipay-checkout-form" class="responsive"></div>';
    const parca = document.createRange().createContextualFragment(icerik);
    el.appendChild(parca);
    return () => {
      el.innerHTML = "";
    };
  }, [icerik]);
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4">
      <div className="mx-auto max-w-2xl rounded-xl bg-white p-4 text-black">
        <div className="mb-2 flex justify-end">
          <button onClick={kapat} aria-label="Kapat"><X className="h-5 w-5" /></button>
        </div>
        <div ref={kap} />
      </div>
    </div>
  );
}

export function PaketSecici({
  paketler,
  mevcutKod,
  aboneMi,
  duzenler,
}: {
  paketler: { kod: string; ad: string; aciklama: string | null; aylik: number; yillik: number; ozellikler: string[] }[];
  mevcutKod: string | null;
  aboneMi: boolean;
  duzenler: boolean;
}) {
  const [periyot, setPeriyot] = useState<"aylik" | "yillik">("aylik");
  const [form, setForm] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [bekliyor, baslat] = useTransition();
  const router = useRouter();

  return (
    <>
      {form && <IyzicoFormu icerik={form} kapat={() => setForm(null)} />}
      {hata && <Uyari tur="hata" className="mb-4">{hata}</Uyari>}
      <div className="mb-4 inline-flex rounded-lg border p-1">
        {(["aylik", "yillik"] as const).map((p) => (
          <button key={p} type="button" onClick={() => setPeriyot(p)} className={`rounded-md px-4 py-1.5 text-sm ${periyot === p ? "bg-primary text-primary-foreground" : ""}`}>
            {p === "aylik" ? "Aylık" : "Yıllık (2 ay hediye)"}
          </button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {paketler.map((p) => {
          const mevcut = p.kod === mevcutKod && aboneMi;
          return (
            <Kart key={p.kod} className={`flex flex-col p-5 ${mevcut ? "border-primary" : ""}`}>
              <h3 className="font-semibold">{p.ad}</h3>
              <p className="text-sm text-muted-foreground">{p.aciklama}</p>
              <p className="mt-3 text-2xl font-bold">
                {tl(periyot === "aylik" ? p.aylik : p.yillik)}
                <span className="text-sm font-normal text-muted-foreground">/{periyot === "aylik" ? "ay" : "yıl"} + KDV</span>
              </p>
              <ul className="mt-3 flex-1 space-y-1 text-sm">
                {p.ozellikler.map((o) => <li key={o} className="flex gap-2"><Check className="h-4 w-4 text-success" />{o}</li>)}
              </ul>
              {duzenler && (
                <Dugme
                  className="mt-4"
                  tur={mevcut ? "cerceve" : "ana"}
                  disabled={mevcut || bekliyor}
                  onClick={() =>
                    baslat(async () => {
                      setHata(null);
                      if (aboneMi) {
                        const r = await paketDegistirEylemi(p.kod);
                        if (!r.ok) setHata(r.mesaj ?? "Paket değiştirilemedi");
                        else router.refresh();
                      } else {
                        const r = await odemeBaslatEylemi(p.kod, periyot);
                        if (r.ok && r.veri) setForm(r.veri.form);
                        else setHata(r.mesaj ?? "Ödeme başlatılamadı");
                      }
                    })
                  }
                >
                  {mevcut ? "Mevcut paketiniz" : aboneMi ? "Bu pakete geç" : "Abone ol"}
                </Dugme>
              )}
            </Kart>
          );
        })}
      </div>
    </>
  );
}

export function KartGuncelleDugmesi() {
  const [form, setForm] = useState<string | null>(null);
  const [bekliyor, baslat] = useTransition();
  return (
    <>
      {form && <IyzicoFormu icerik={form} kapat={() => setForm(null)} />}
      <Dugme
        tur="cerceve"
        boyut="kucuk"
        disabled={bekliyor}
        onClick={() =>
          baslat(async () => {
            const r = await kartGuncelleEylemi();
            if (r.ok && r.veri) setForm(r.veri.form);
            else alert(r.mesaj);
          })
        }
      >
        Kart bilgilerini güncelle
      </Dugme>
    </>
  );
}
