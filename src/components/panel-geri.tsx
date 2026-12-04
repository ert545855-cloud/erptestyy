"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

export function PanelGeri({ taban }: { taban: string }) {
  const path = usePathname(),
    query = useSearchParams().toString(),
    router = useRouter();
  const son = useRef<string | null>(null);
  const url = path + (query ? "?" + query : "");
  useEffect(() => {
    const onceki = son.current;
    if (history.state?.erpSayfa !== url) {
      history.replaceState(
        {
          ...history.state,
          erpSayfa: url,
          erpGeri: onceki && onceki !== url ? onceki : null,
        },
        "",
      );
    }
    son.current = url;
  }, [url]);
  const goreli = path.replace(/^\/f\/[^/]+|^\/admin(?=\/|$)/, "");
  if (!goreli || goreli === "/") return null;
  function don() {
    if (history.state?.erpGeri) {
      router.back();
      return;
    }
    const parent = ["/belgeler/satis", "/belgeler/alis"].includes(goreli)
      ? ""
      : goreli.startsWith("/eklentiler/baglanti/")
        ? "/eklentiler"
        : goreli.startsWith("/belgeler/")
          ? "/belgeler/satis"
          : goreli.split("/").slice(0, -1).join("/");
    router.replace(taban + parent || "/");
  }
  return (
    <button
      onClick={don}
      type="button"
      className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg border px-2 text-sm"
      aria-label="Geri dön"
    >
      <ArrowLeft size={17} />
      Geri
    </button>
  );
}
