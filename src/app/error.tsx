"use client";

import { useEffect } from "react";
import { Dugme, DugmeBaglanti } from "@/components/ui";

// Sunucu tarafında beklenmeyen bir hata olduğunda ham "Application error" ekranı yerine gösterilir.
// Hatanın ayrıntısı sunucu kayıtlarına yazılır; kullanıcıya yalnızca takip kodu gösterilir.
export default function HataSayfasi({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border bg-card p-6 text-center shadow-sm">
        <h1 className="text-xl font-semibold">Bir sorun oluştu</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          İsteğiniz şu anda tamamlanamadı. Birkaç dakika sonra tekrar deneyin; sorun sürerse destek ekibine aşağıdaki
          takip kodunu iletin.
        </p>
        {error.digest && (
          <p className="mt-3 rounded bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">Takip kodu: {error.digest}</p>
        )}
        <div className="mt-6 flex justify-center gap-2">
          <Dugme onClick={() => reset()}>Tekrar dene</Dugme>
          <DugmeBaglanti href="/" tur="cerceve">
            Ana sayfa
          </DugmeBaglanti>
        </div>
      </div>
    </div>
  );
}
