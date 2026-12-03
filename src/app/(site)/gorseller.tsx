import { Search } from "lucide-react";

export function AlanAdiOrnegi() {
  const satirlar = [
    { ad: "formatolye.com", d: "Müsait", f: "520 ₺/yıl", ok: true },
    { ad: "formatolye.store", d: "Müsait", f: "190 ₺/yıl", ok: true },
    { ad: "form.com", d: "Alınmış", f: "", ok: false },
  ];
  return (
    <div className="rounded-xl border border-[color:var(--border)] bg-card p-3 text-sm">
      <div className="mb-2 flex items-center gap-2 rounded-lg bg-[color:var(--zemin)] px-3 py-2 text-muted-foreground">
        <Search className="h-4 w-4" /> formatolye
      </div>
      <ul className="divide-y divide-[color:var(--border)]">
        {satirlar.map((s) => (
          <li key={s.ad} className="flex items-center gap-2 py-2">
            <span className={s.ok ? "font-medium" : "text-muted-foreground line-through"}>{s.ad}</span>
            <span className={`ml-auto text-xs ${s.ok ? "text-[color:var(--turkuaz)] dark:text-[color:var(--turkuaz-acik)]" : "text-muted-foreground"}`}>{s.d}</span>
            {s.f && <span className="w-20 text-right text-xs tabular-nums text-muted-foreground">{s.f}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
