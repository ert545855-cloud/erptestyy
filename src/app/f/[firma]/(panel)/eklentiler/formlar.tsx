"use client";

import { IslemFormu, GonderDugmesi, OnayliIslem } from "@/components/istemci";
import { Alan, Girdi, Secim } from "@/components/ui";
import type { AyarAlani } from "@/eklentiler/tipler";
import { eklentiAyarEylemi, eklentiDurumEylemi } from "../ayarlar/eylemler";

export function EklentiDugmesi({ kod, aktif, devreDisi }: { kod: string; aktif: boolean; devreDisi?: boolean }) {
  if (devreDisi) return <span className="text-xs text-muted-foreground">Paket gerekli</span>;
  return (
    <OnayliIslem eylem={eklentiDurumEylemi} tur={aktif ? "cerceve" : "ana"} gizliAlanlar={{ kod, aktif: aktif ? "false" : "true" }}>
      {aktif ? "Kapat" : "Aç"}
    </OnayliIslem>
  );
}

export function EklentiAyarFormu({
  kod,
  alanlar,
  degerler,
  saltOkunur,
}: {
  kod: string;
  alanlar: AyarAlani[];
  degerler: Record<string, unknown>;
  saltOkunur: boolean;
}) {
  return (
    <IslemFormu eylem={eklentiAyarEylemi} className="mt-3 space-y-3">
      {() => (
        <fieldset disabled={saltOkunur} className="space-y-3">
          <input type="hidden" name="kod" value={kod} />
          {alanlar.map((a) => {
            const v = degerler[a.ad] ?? a.varsayilan;
            if (a.tip === "onay")
              return (
                <label key={a.ad} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name={a.ad} defaultChecked={v === true} /> {a.etiket}
                </label>
              );
            if (a.tip === "secim")
              return (
                <Alan key={a.ad} etiket={a.etiket} aciklama={a.aciklama}>
                  <Secim name={a.ad} defaultValue={String(v ?? "")}>
                    {a.secenekler?.map((s) => <option key={s.deger} value={s.deger}>{s.etiket}</option>)}
                  </Secim>
                </Alan>
              );
            return (
              <Alan key={a.ad} etiket={a.etiket} aciklama={a.aciklama}>
                <Girdi name={a.ad} type={a.tip === "eposta" ? "email" : "text"} inputMode={a.tip === "sayi" ? "decimal" : undefined} defaultValue={v === null || v === undefined ? "" : String(v)} />
              </Alan>
            );
          })}
          <GonderDugmesi boyut="kucuk">Kaydet</GonderDugmesi>
        </fieldset>
      )}
    </IslemFormu>
  );
}
