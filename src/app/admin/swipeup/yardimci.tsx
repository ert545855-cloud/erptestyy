import { Uyari } from "@/components/ui";

/** SwipeUp çağrısını sayfayı çökertmeden yapar: hata olursa mesajı döndürür */
export async function guvenli<T>(fn: () => Promise<T>): Promise<{ veri: T; hata: null } | { veri: null; hata: string }> {
  try {
    return { veri: await fn(), hata: null };
  } catch (e) {
    return { veri: null, hata: e instanceof Error && e.name === "KullaniciHatasi" ? e.message : "SwipeUp verisi alınamadı." };
  }
}

export function SuHata({ mesaj }: { mesaj: string }) {
  return <Uyari tur="hata">{mesaj}</Uyari>;
}

export const zaman = (ms?: number | null) =>
  ms ? new Date(ms).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

/** 14 günlük küçük sütun grafiği */
export function MiniGrafik({ seri, etiket }: { seri: { day: string; n: number }[]; etiket: string }) {
  const enBuyuk = Math.max(1, ...seri.map((s) => s.n));
  const toplam = seri.reduce((a, s) => a + s.n, 0);
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-muted-foreground">{etiket}</span>
        <span className="font-semibold tabular-nums">{toplam.toLocaleString("tr-TR")}</span>
      </div>
      <div className="mt-2 flex h-16 items-end gap-1" role="img" aria-label={`${etiket}, son 14 gün`}>
        {seri.map((s, i) => (
          <div
            key={s.day}
            title={`${s.day}: ${s.n}`}
            className={`flex-1 rounded-t ${i === seri.length - 1 ? "bg-primary" : "bg-primary/40"}`}
            style={{ height: `${Math.max(s.n ? 6 : 2, (s.n / enBuyuk) * 100)}%` }}
          />
        ))}
      </div>
    </div>
  );
}
