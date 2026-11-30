import Link from "next/link";
import { env } from "@/lib/env";
import { swipeup, swipeupAcikMi, type SuSikayet } from "@/modules/swipeup/istemci";
import { Kart, Rozet } from "@/components/ui";
import { SuSikayetIslemleri } from "../islemler";
import { guvenli, SuHata, zaman } from "../yardimci";

export const dynamic = "force-dynamic";
export const metadata = { title: "SwipeUp şikayetleri" };

export default async function SwipeUpSikayetler({ searchParams }: { searchParams: Promise<{ durum?: string }> }) {
  if (!swipeupAcikMi()) return null;
  const t = env().TENANT_MODE === "subdomain" ? "/swipeup" : "/admin/swipeup";
  const durum = (await searchParams).durum === "all" ? "all" : "open";
  const r = await guvenli(() => swipeup<SuSikayet[]>(`reports?status=${durum}`));

  return (
    <div className="space-y-4">
      <div className="flex gap-2 text-sm">
        <Link href={`${t}/sikayetler`} className={`rounded-full border px-3 py-1 ${durum === "open" ? "bg-accent font-medium" : "text-muted-foreground"}`}>
          Açık
        </Link>
        <Link href={`${t}/sikayetler?durum=all`} className={`rounded-full border px-3 py-1 ${durum === "all" ? "bg-accent font-medium" : "text-muted-foreground"}`}>
          Tümü
        </Link>
      </div>
      {r.hata !== null ? (
        <SuHata mesaj={r.hata} />
      ) : r.veri.length === 0 ? (
        <Kart className="px-5 py-10 text-center text-sm text-muted-foreground">{durum === "open" ? "Açık şikayet yok." : "Şikayet yok."}</Kart>
      ) : (
        <div className="space-y-3">
          {r.veri.map((s) => (
            <Kart key={s.id} className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Rozet tur={s.status === "open" ? "uyari" : "gri"}>{s.status === "open" ? "Açık" : "Kapandı"}</Rozet>
                <span className="font-medium">{s.reason}</span>
                <span className="text-muted-foreground">· {zaman(s.at)}</span>
                {s.sameTarget > 1 && <Rozet tur="tehlike">Bu kişi hakkında {s.sameTarget} şikayet</Rozet>}
              </div>
              <p className="text-sm text-muted-foreground">
                <b className="text-foreground">@{s.fromUser?.username ?? "?"}</b> şikayet etti →{" "}
                <b className="text-foreground">{s.toUser ? `@${s.toUser.username}` : "silinmiş hesap"}</b>
                {s.toUser && s.toUser.status !== "active" && <span className="text-destructive"> (zaten {s.toUser.status === "banned" ? "yasaklı" : "askıda"})</span>}
              </p>
              {s.details && <p className="rounded-xl border bg-background/30 px-3 py-2 text-sm">“{s.details}”</p>}
              {s.content && (
                <p className="rounded-xl border border-dashed px-3 py-2 text-sm text-muted-foreground">
                  İçerik:{" "}
                  {s.content.kind === "gone"
                    ? `artık yok (${s.content.why})`
                    : s.content.kind === "place"
                      ? s.content.where
                      : s.content.text || "(metin yok)"}
                </p>
              )}
              {s.status === "open" && <SuSikayetIslemleri id={s.id} hedefVar={!!s.toUser} />}
            </Kart>
          ))}
        </div>
      )}
    </div>
  );
}
