import Link from "next/link";
import { swipeup, swipeupAcikMi, type SuDestekOzet } from "@/modules/swipeup/istemci";
import { Kart, Rozet } from "@/components/ui";
import { DurumSekmeleri, suTaban } from "../durum-sekmeleri";
import { guvenli, SuHata, zaman } from "../yardimci";

export const dynamic = "force-dynamic";
export const metadata = { title: "SwipeUp destek" };

const DESTEK_DURUM: Record<string, "uyari" | "basari" | "gri"> = { open: "uyari", answered: "basari", closed: "gri" };

export default async function SwipeUpDestek({ searchParams }: { searchParams: Promise<{ durum?: string }> }) {
  if (!swipeupAcikMi()) return null;
  const d = (await searchParams).durum;
  const durum = ["answered", "closed", "all"].includes(d ?? "") ? d! : "open";
  const r = await guvenli(() => swipeup<{ items: SuDestekOzet[]; counts: Record<string, number> }>(`support?status=${durum}`));
  const c = r.veri?.counts ?? {};
  return (
    <div className="space-y-4">
      <DurumSekmeleri
        taban={suTaban("/destek")}
        secili={durum}
        secenekler={[
          ["open", `Açık (${c.open ?? 0})`],
          ["answered", `Cevaplanan (${c.answered ?? 0})`],
          ["closed", `Kapanan (${c.closed ?? 0})`],
          ["all", "Tümü"],
        ]}
      />
      {r.hata !== null ? (
        <SuHata mesaj={r.hata} />
      ) : r.veri.items.length === 0 ? (
        <Kart className="px-5 py-10 text-center text-sm text-muted-foreground">Talep yok.</Kart>
      ) : (
        <Kart>
          <ul className="divide-y">
            {r.veri.items.map((t) => (
              <li key={t.id}>
                <Link href={suTaban(`/destek/${t.id}`)} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 transition hover:bg-accent">
                  <span className="font-mono text-xs text-muted-foreground">#{t.no}</span>
                  <span className="font-medium">{t.subject}</span>
                  <Rozet tur={DESTEK_DURUM[t.status] ?? "gri"}>{t.statusLabel}</Rozet>
                  <Rozet tur="gri">{t.categoryLabel}</Rozet>
                  {t.adminUnread && <Rozet tur="tehlike">Yeni mesaj</Rozet>}
                  <span className="ml-auto text-xs text-muted-foreground">
                    @{t.user?.username ?? "?"} · {zaman(t.lastAt)}
                  </span>
                  <span className="w-full truncate text-sm text-muted-foreground">
                    {t.lastFrom === "admin" ? "Siz: " : ""}
                    {t.last}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Kart>
      )}
    </div>
  );
}
