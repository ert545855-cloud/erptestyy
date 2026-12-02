"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Kart, MetinAlani, Rozet } from "@/components/ui";
import { modulleriTamamla, type SecilebilirModul } from "@/modules/kurulum/moduller";
import { kurulumTamamlaEylemi } from "./eylemler";

type ModulSecenegi = { kod: SecilebilirModul; ad: string; aciklama: string; gerekli?: SecilebilirModul[]; pakette: boolean };
type Sablon = { kod: string; ad: string; aciklama: string; moduller: SecilebilirModul[] };

export function ModulSecici({
  moduller,
  secili,
  setSecili,
}: {
  moduller: ModulSecenegi[];
  secili: SecilebilirModul[];
  setSecili: (s: SecilebilirModul[]) => void;
}) {
  const degistir = (m: ModulSecenegi) => {
    if (!m.pakette) return;
    if (secili.includes(m.kod)) {
      // Bu modülü gerektiren seçili modüller varsa kapatılamaz
      const bagli = moduller.filter((x) => secili.includes(x.kod) && x.gerekli?.includes(m.kod));
      if (bagli.length) return;
      setSecili(secili.filter((x) => x !== m.kod));
    } else setSecili(modulleriTamamla([...secili, m.kod]));
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {moduller.map((m) => {
        const acik = secili.includes(m.kod);
        const kilitli = acik && moduller.some((x) => secili.includes(x.kod) && x.gerekli?.includes(m.kod));
        return (
          <button
            key={m.kod}
            type="button"
            onClick={() => degistir(m)}
            disabled={!m.pakette}
            aria-pressed={acik}
            className={`flex gap-3 rounded-lg border p-4 text-left transition ${acik ? "border-primary bg-primary/5" : "hover:bg-muted/50"} ${!m.pakette ? "cursor-not-allowed opacity-50" : ""}`}
          >
            <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border ${acik ? "border-primary bg-primary text-primary-foreground" : ""}`}>
              {acik && <Check className="h-3.5 w-3.5" />}
            </span>
            <span>
              <span className="flex flex-wrap items-center gap-2 font-medium">
                {m.ad}
                {!m.pakette && <Rozet tur="gri">Paketinizde yok</Rozet>}
                {kilitli && <Rozet tur="varsayilan">Diğer seçimler için gerekli</Rozet>}
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">{m.aciklama}</span>
            </span>
            {acik && <input type="hidden" name="moduller" value={m.kod} />}
          </button>
        );
      })}
    </div>
  );
}

export function KurulumFormu({ sablonlar, moduller, varsayilanKategoriler }: { sablonlar: Sablon[]; moduller: ModulSecenegi[]; varsayilanKategoriler: string[] }) {
  const pakette = (l: SecilebilirModul[]) => l.filter((m) => moduller.find((x) => x.kod === m)?.pakette);
  const [sablon, setSablon] = useState<string | null>(null);
  const [secili, setSecili] = useState<SecilebilirModul[]>([]);

  return (
    <IslemFormu eylem={kurulumTamamlaEylemi} className="mt-8 space-y-8">
      {({ hatalar }) => (
        <>
          <section>
            <h2 className="text-lg font-semibold">1. İşletmeniz hangisine benziyor?</h2>
            <p className="text-sm text-muted-foreground">Bir başlangıç seçin; özellikleri bir sonraki adımda tek tek açıp kapatabilirsiniz.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {sablonlar.map((s) => (
                <button
                  key={s.kod}
                  type="button"
                  onClick={() => {
                    setSablon(s.kod);
                    setSecili(modulleriTamamla(pakette(s.moduller)));
                  }}
                  className={`rounded-lg border p-4 text-left transition ${sablon === s.kod ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
                >
                  <span className="font-medium">{s.ad}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{s.aciklama}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setSablon("ozel");
                  setSecili([]);
                }}
                className={`rounded-lg border border-dashed p-4 text-left transition ${sablon === "ozel" ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
              >
                <span className="font-medium">Kendim seçeceğim</span>
                <span className="mt-1 block text-xs text-muted-foreground">Boş başla, özellikleri tek tek seç</span>
              </button>
            </div>
          </section>

          <section>
            <h2 className="text-lg font-semibold">2. Kullanacağınız özellikler</h2>
            <div className="mt-3">
              <ModulSecici moduller={moduller} secili={secili} setSecili={setSecili} />
            </div>
            {hatalar.moduller && <p className="mt-2 text-sm text-destructive">{hatalar.moduller[0]}</p>}
          </section>

          {secili.includes("ariza") && (
            <section>
              <h2 className="text-lg font-semibold">3. Arıza kategorileri</h2>
              <Kart className="mt-3 p-4">
                <Alan etiket="Her satıra bir kategori" ad="arizaKategorileri" aciklama="Kendi tesisinize göre düzenleyin; sonradan Arıza → Tanımlar'dan da değiştirebilirsiniz.">
                  <MetinAlani id="arizaKategorileri" name="arizaKategorileri" rows={8} defaultValue={varsayilanKategoriler.join("\n")} />
                </Alan>
              </Kart>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t pt-6">
            <GonderDugmesi boyut="buyuk" disabled={!secili.length} bekleme="Kuruluyor…">
              Kurulumu tamamla
            </GonderDugmesi>
            <span className="text-sm text-muted-foreground">{secili.length ? `${secili.length} özellik seçildi` : "En az bir özellik seçin"}</span>
          </div>
        </>
      )}
    </IslemFormu>
  );
}
