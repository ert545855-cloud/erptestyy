import Link from "next/link";
import { swipeup, swipeupAcikMi, type SuDestek } from "@/modules/swipeup/istemci";
import { Kart, Rozet } from "@/components/ui";
import { SuDestekCevap } from "../../islemler";
import { suTaban } from "../../durum-sekmeleri";
import { guvenli, SuHata, zaman } from "../../yardimci";

export const dynamic = "force-dynamic";
export const metadata = { title: "SwipeUp destek talebi" };

export default async function SwipeUpDestekTalebi({ params }: { params: Promise<{ id: string }> }) {
  if (!swipeupAcikMi()) return null;
  const id = (await params).id.replace(/[^\w-]/g, "").slice(0, 64);
  const r = await guvenli(() => swipeup<SuDestek>(`support/${id}`));
  if (r.hata !== null) return <SuHata mesaj={r.hata} />;
  const t = r.veri;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href={suTaban("/destek")} className="text-sm text-muted-foreground hover:text-foreground">
        ← Destek talepleri
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">
          #{t.no} · {t.subject}
        </h2>
        <Rozet tur={t.status === "open" ? "uyari" : t.status === "answered" ? "basari" : "gri"}>{t.statusLabel}</Rozet>
        <Rozet tur="gri">{t.categoryLabel}</Rozet>
      </div>
      <p className="text-sm text-muted-foreground">
        @{t.user?.username ?? "?"} · açıldı {zaman(t.at)}
      </p>
      <Kart className="space-y-3 p-4">
        {t.msgs.map((m) => (
          <div key={m.id} className={`flex ${m.from === "admin" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${m.from === "admin" ? "bg-primary text-primary-foreground" : "border bg-background/40"}`}>
              <p className="whitespace-pre-wrap">{m.text}</p>
              <p className={`mt-1 text-[11px] ${m.from === "admin" ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                {m.from === "admin" ? (m.by ?? "Destek") : `@${t.user?.username ?? "kullanıcı"}`} · {zaman(m.at)}
              </p>
            </div>
          </div>
        ))}
      </Kart>
      <Kart className="p-4">
        <SuDestekCevap id={t.id} kapali={t.status === "closed"} />
      </Kart>
    </div>
  );
}
