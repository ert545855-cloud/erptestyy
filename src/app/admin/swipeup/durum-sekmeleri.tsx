import Link from "next/link";

/** Liste sayfalarında durum filtresi (Açık / Tümü gibi) */
export function DurumSekmeleri({ taban, secili, secenekler }: { taban: string; secili: string; secenekler: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-2 text-sm">
      {secenekler.map(([deger, ad], i) => (
        <Link
          key={deger}
          href={i === 0 ? taban : `${taban}?durum=${deger}`}
          className={`rounded-full border px-3 py-1 ${secili === deger ? "bg-accent font-medium" : "text-muted-foreground"}`}
        >
          {ad}
        </Link>
      ))}
    </div>
  );
}

export const suTaban = (alt: string) => `${process.env.TENANT_MODE === "subdomain" ? "/swipeup" : "/admin/swipeup"}${alt}`;
