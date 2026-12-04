"use client";
import { useState } from "react";
export function KayitFormu({
  islem,
  children,
}: {
  islem: (fd: FormData) => Promise<{ ok: boolean; mesaj?: string }>;
  children: React.ReactNode;
}) {
  const [mesaj, setMesaj] = useState(""),
    [bekle, setBekle] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (bekle) return;
        const fd = new FormData(
          e.currentTarget,
          (e.nativeEvent as SubmitEvent).submitter,
        );
        setBekle(true);
        try {
          const r = await islem(fd);
          setMesaj(r.mesaj ?? (r.ok ? "Kaydedildi." : "İşlem tamamlanamadı."));
        } catch {
          setMesaj("Bağlantı kesildi. Sayfayı kontrol edin.");
        } finally {
          setBekle(false);
        }
      }}
    >
      <fieldset disabled={bekle}>{children}</fieldset>
      <p role="status">{mesaj}</p>
    </form>
  );
}
