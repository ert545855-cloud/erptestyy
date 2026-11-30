"use client";

import { useEffect, useRef, useState } from "react";
import { ScanLine, X } from "lucide-react";
import { Dugme } from "./ui";

/**
 * Telefon/bilgisayar kamerasıyla barkod okuma (@zxing/browser).
 * Arka kamerayı tercih eder; okununca onOku çağrılır ve kamera kapanır.
 */
export function BarkodOkuyucu({ onOku, etiket = "Kamerayla okut" }: { onOku: (kod: string) => void; etiket?: string }) {
  const [acik, setAcik] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!acik) return;
    let durdur: (() => void) | undefined;
    let iptal = false;
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const okuyucu = new BrowserMultiFormatReader();
        const kontrol = await okuyucu.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } } },
          video.current!,
          (sonuc) => {
            if (sonuc && !iptal) {
              iptal = true;
              navigator.vibrate?.(80);
              onOku(sonuc.getText());
              setAcik(false);
            }
          },
        );
        durdur = () => kontrol.stop();
      } catch (e) {
        setHata(
          (e as Error)?.name === "NotAllowedError"
            ? "Kamera izni verilmedi. Tarayıcı ayarlarından kamera iznini açın."
            : "Kamera açılamadı. HTTPS bağlantısı ve kamera izni gerekir.",
        );
      }
    })();
    return () => {
      iptal = true;
      durdur?.();
    };
  }, [acik, onOku]);

  return (
    <>
      <Dugme type="button" tur="cerceve" onClick={() => { setHata(null); setAcik(true); }}>
        <ScanLine /> {etiket}
      </Dugme>
      {acik && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4">
          <div className="relative w-full max-w-md overflow-hidden rounded-xl">
            <video ref={video} className="aspect-[3/4] w-full object-cover sm:aspect-video" muted playsInline />
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/80 shadow-[0_0_12px_red]" />
          </div>
          {hata && <p className="mt-4 text-center text-sm text-red-300">{hata}</p>}
          <p className="mt-4 text-sm text-white/70">Barkodu kırmızı çizgiye hizalayın</p>
          <Dugme type="button" tur="ikincil" className="mt-4" onClick={() => setAcik(false)}>
            <X /> Kapat
          </Dugme>
        </div>
      )}
    </>
  );
}
