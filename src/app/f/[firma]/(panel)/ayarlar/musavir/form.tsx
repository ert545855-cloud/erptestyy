"use client";

import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Girdi } from "@/components/ui";
import { davetEylemi } from "../eylemler";

export function MusavirDavetFormu({ rolId }: { rolId: string }) {
  return (
    <IslemFormu eylem={davetEylemi} sifirla className="flex flex-wrap items-end gap-2">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="rolId" value={rolId} />
          <Alan etiket="Müşavirin e-postası" ad="eposta" hata={hatalar.eposta} className="min-w-56 flex-1">
            <Girdi id="eposta" name="eposta" type="email" placeholder="musavir@ornek.com" />
          </Alan>
          <GonderDugmesi>Davet gönder</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
