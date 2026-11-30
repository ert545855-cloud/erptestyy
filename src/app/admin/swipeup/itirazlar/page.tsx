import { swipeup, swipeupAcikMi, type SuItiraz } from "@/modules/swipeup/istemci";
import { Kart, Rozet } from "@/components/ui";
import { suItirazEylemi } from "../eylemler";
import { SuKararFormu } from "../islemler";
import { DurumSekmeleri, suTaban } from "../durum-sekmeleri";
import { guvenli, SuHata, zaman } from "../yardimci";

export const dynamic = "force-dynamic";
export const metadata = { title: "SwipeUp itirazları" };

export default async function SwipeUpItirazlar({ searchParams }: { searchParams: Promise<{ durum?: string }> }) {
  if (!swipeupAcikMi()) return null;
  const durum = (await searchParams).durum === "all" ? "all" : "open";
  const r = await guvenli(() => swipeup<SuItiraz[]>(`appeals?status=${durum}`));
  return (
    <div className="space-y-4">
      <DurumSekmeleri taban={suTaban("/itirazlar")} secili={durum} secenekler={[["open", "Açık"], ["all", "Tümü"]]} />
      {r.hata !== null ? (
        <SuHata mesaj={r.hata} />
      ) : r.veri.length === 0 ? (
        <Kart className="px-5 py-10 text-center text-sm text-muted-foreground">Açık itiraz yok.</Kart>
      ) : (
        <div className="space-y-3">
          {r.veri.map((a) => (
            <Kart key={a.id} className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">@{a.user?.username ?? "silinmiş hesap"}</span>
                <Rozet tur={a.status === "open" ? "uyari" : a.status === "accepted" ? "basari" : "gri"}>
                  {a.status === "open" ? "Açık" : a.status === "accepted" ? "Kabul edildi" : "Reddedildi"}
                </Rozet>
                <span className="text-xs text-muted-foreground">{zaman(a.at)}</span>
              </div>
              {(a.user?.banReason || a.ban?.reason) && (
                <p className="text-xs text-destructive">Yasak sebebi: {a.user?.banReason || a.ban?.reason}</p>
              )}
              <p className="rounded-xl border bg-background/30 px-3 py-2 text-sm">“{a.text}”</p>
              {a.status === "open" && (
                <SuKararFormu id={a.id} eylem={suItirazEylemi} olumlu="Kabul et, hesabı aç" olumsuz="Reddet" olumluDeger="kabul" olumsuzDeger="ret" />
              )}
            </Kart>
          ))}
        </div>
      )}
    </div>
  );
}
