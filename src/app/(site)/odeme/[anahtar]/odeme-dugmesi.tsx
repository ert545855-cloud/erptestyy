"use client";

import { useActionState } from "react";
import { CreditCard, Loader2 } from "lucide-react";
import { odemeBaslatEylemi } from "./eylemler";

export function OdemeDugmesi({ anahtar, tutar }: { anahtar: string; tutar: string }) {
  const [durum, eylem, bekliyor] = useActionState(odemeBaslatEylemi, null);
  return (
    <form action={eylem} className="space-y-3">
      <input type="hidden" name="anahtar" value={anahtar} />
      <button
        type="submit"
        disabled={bekliyor}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary text-base font-semibold text-primary-foreground disabled:opacity-70"
      >
        {bekliyor ? <Loader2 className="h-5 w-5 animate-spin" /> : <CreditCard className="h-5 w-5" />}
        {tutar} öde
      </button>
      {durum?.hata && <p className="text-center text-sm text-destructive">{durum.hata}</p>}
    </form>
  );
}
