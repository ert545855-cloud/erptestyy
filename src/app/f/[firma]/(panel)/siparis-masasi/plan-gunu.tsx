"use client";
import { useState } from "react";
import { planKaydet } from "./eylemler";
export function PlanGunu({ id, gun }: { id: string; gun: string | null }) {
  const [tarih, set] = useState(gun ?? ""),
    [bekle, basla] = useState(false),
    [mesaj, bildir] = useState("");
  return (
    <div>
      <input
        aria-label="Planlanan kargo günü"
        type="date"
        value={tarih}
        disabled={bekle}
        onChange={(e) => set(e.target.value)}
      />
      {tarih !== (gun ?? "") && (
        <button
          className="underline"
          disabled={bekle}
          onClick={async () => {
            basla(true);
            try {
              const r = await planKaydet(id, gun, tarih);
              bildir(r.mesaj ?? "");
            } catch {
              bildir("Kaydedilemedi. Yeniden deneyin.");
            } finally {
              basla(false);
            }
          }}
        >
          Kaydet
        </button>
      )}
      <small role="status">{mesaj}</small>
    </div>
  );
}
