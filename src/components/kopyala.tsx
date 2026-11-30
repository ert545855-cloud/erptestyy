"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Dugme } from "@/components/ui";

/** Salt okunur metin + kopyala düğmesi (bağlantılar, webhook adresleri) */
export function Kopyala({ metin, etiket }: { metin: string; etiket: string }) {
  const [oldu, setOldu] = useState(false);
  return (
    <div>
      {etiket && <p className="mb-1 text-xs text-muted-foreground">{etiket}</p>}
      <div className="flex gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg border bg-background/40 px-3 py-2 text-xs">{metin}</code>
        <Dugme
          type="button"
          tur="cerceve"
          boyut="kucuk"
          aria-label={`${etiket || "Metni"} kopyala`}
          onClick={async () => {
            await navigator.clipboard.writeText(metin);
            setOldu(true);
            setTimeout(() => setOldu(false), 1500);
          }}
        >
          {oldu ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </Dugme>
      </div>
    </div>
  );
}
