"use client";

import { useState } from "react";
import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import type { SecilebilirModul } from "@/modules/kurulum/moduller";
import { ModulSecici } from "../../../kurulum/kurulum-formu";
import { modulleriKaydetEylemi } from "./eylemler";

type ModulSecenegi = { kod: SecilebilirModul; ad: string; aciklama: string; gerekli?: SecilebilirModul[]; pakette: boolean };

export function ModulFormu({ moduller, baslangic, saltOkunur }: { moduller: ModulSecenegi[]; baslangic: SecilebilirModul[]; saltOkunur: boolean }) {
  const [secili, setSecili] = useState(baslangic);
  return (
    <IslemFormu eylem={modulleriKaydetEylemi} className="space-y-6">
      {({ hatalar }) => (
        <fieldset disabled={saltOkunur} className="space-y-6">
          <ModulSecici moduller={moduller} secili={secili} setSecili={setSecili} />
          {hatalar.moduller && <p className="text-sm text-destructive">{hatalar.moduller[0]}</p>}
          <GonderDugmesi disabled={!secili.length}>Kaydet</GonderDugmesi>
        </fieldset>
      )}
    </IslemFormu>
  );
}
