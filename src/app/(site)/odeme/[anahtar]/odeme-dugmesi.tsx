"use client";

import { useActionState } from "react";
import { CreditCard, Loader2 } from "lucide-react";
import { odemeBaslatEylemi } from "./eylemler";

export function OdemeDugmesi({ anahtar, tutar, kimlikGerekli, ilGerekli }: { anahtar: string; tutar: string; kimlikGerekli?: boolean; ilGerekli?: boolean }) {
  const [durum, eylem, bekliyor] = useActionState(odemeBaslatEylemi, null);
  return (
    <form action={eylem} className="space-y-3">
      <input type="hidden" name="anahtar" value={anahtar} />
      {kimlikGerekli && <label className="block space-y-1 text-sm"><span>Ödeme için T.C. kimlik numarası</span>
        <input required name="kimlik" pattern="[0-9]{11}" maxLength={11} inputMode="numeric" autoComplete="off" className="block w-full rounded-lg border bg-background p-3" />
      </label>}
      {ilGerekli && <label className="block space-y-1 text-sm"><span>Teslimat ili</span>
        <input required name="il" maxLength={60} autoComplete="address-level1" className="block w-full rounded-lg border bg-background p-3" />
      </label>}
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
