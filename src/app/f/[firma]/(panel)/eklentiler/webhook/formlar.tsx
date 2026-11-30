"use client";

import { useState } from "react";
import { IslemFormu, GonderDugmesi, OnayliIslem } from "@/components/istemci";
import { Alan, Girdi, Uyari } from "@/components/ui";
import { webhookEylemi } from "../../ayarlar/eylemler";

export function WebhookFormu({ olaylar }: { olaylar: string[] }) {
  const [gizli, setGizli] = useState<string | null>(null);
  return (
    <>
      {gizli && (
        <Uyari tur="basari" className="mb-4">
          Gizli anahtar: <code className="break-all font-mono">{gizli}</code>
        </Uyari>
      )}
      <IslemFormu eylem={webhookEylemi} sifirla className="space-y-3" onBasari={(s) => setGizli((s.veri as { gizli?: string })?.gizli ?? null)}>
        {({ hatalar }) => (
          <>
            <Alan etiket="Adres (https)" ad="url" hata={hatalar.url}>
              <Girdi name="url" placeholder="https://ornek.com/erp-webhook" />
            </Alan>
            <fieldset className="space-y-1">
              <legend className="mb-1 text-sm font-medium">Olaylar</legend>
              {hatalar.olaylar && <p className="text-xs text-destructive">{hatalar.olaylar[0]}</p>}
              {olaylar.map((o) => (
                <label key={o} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="olay" value={o} defaultChecked /> <code>{o}</code>
                </label>
              ))}
            </fieldset>
            <GonderDugmesi>Ekle</GonderDugmesi>
          </>
        )}
      </IslemFormu>
    </>
  );
}

export function WebhookSil({ id }: { id: string }) {
  return (
    <OnayliIslem eylem={webhookEylemi} tur="hayalet" onayMetni="Webhook silinsin mi?" gizliAlanlar={{ id, islem: "sil" }}>
      Sil
    </OnayliIslem>
  );
}
