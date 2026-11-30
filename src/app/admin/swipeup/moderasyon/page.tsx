import { swipeup, swipeupAcikMi, type SuTespit } from "@/modules/swipeup/istemci";
import { Kart, Rozet } from "@/components/ui";
import { suTespitEylemi } from "../eylemler";
import { SuSikayetIslemleri } from "../islemler";
import { DurumSekmeleri, suTaban } from "../durum-sekmeleri";
import { guvenli, SuHata, zaman } from "../yardimci";

export const dynamic = "force-dynamic";
export const metadata = { title: "SwipeUp otomatik moderasyon" };

export default async function SwipeUpModerasyon({ searchParams }: { searchParams: Promise<{ durum?: string }> }) {
  if (!swipeupAcikMi()) return null;
  const durum = (await searchParams).durum === "all" ? "all" : "open";
  const r = await guvenli(() => swipeup<SuTespit[]>(`flags?status=${durum}`));
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Sohbetlerde ve genel sohbette hakaret, tehdit ve benzeri içerikler otomatik olarak işaretlenir.</p>
      <DurumSekmeleri taban={suTaban("/moderasyon")} secili={durum} secenekler={[["open", "Açık"], ["all", "Tümü"]]} />
      {r.hata !== null ? (
        <SuHata mesaj={r.hata} />
      ) : r.veri.length === 0 ? (
        <Kart className="px-5 py-10 text-center text-sm text-muted-foreground">Açık kayıt yok.</Kart>
      ) : (
        <div className="space-y-3">
          {r.veri.map((f) => (
            <Kart key={f.id} className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Rozet tur={f.level === "high" ? "tehlike" : "uyari"}>{f.level === "high" ? "Ciddi" : "Düşük"}</Rozet>
                <span className="font-medium">{f.reason}</span>
                <span className="text-xs text-muted-foreground">· {zaman(f.at)}</span>
                {(f.userFlags ?? 0) > 1 && <Rozet tur="tehlike">Bu kişinin {f.userFlags} kaydı var</Rozet>}
              </div>
              <p className="text-sm text-muted-foreground">
                <b className="text-foreground">@{f.user?.username ?? "?"}</b>
                {f.to?.length ? ` → ${f.to.map((x) => "@" + x.username).join(", ")}` : ""}
              </p>
              {f.context?.length ? (
                <ul className="space-y-1 rounded-xl border bg-background/30 p-3 text-sm">
                  {f.context.map((m) => (
                    <li key={m.id} className={m.flagged ? "font-medium text-destructive" : "text-muted-foreground"}>
                      {m.from ? <span className="mr-1 text-xs">@{m.from}:</span> : null}
                      {m.text}
                    </li>
                  ))}
                </ul>
              ) : (
                f.text && <p className="rounded-xl border bg-background/30 px-3 py-2 text-sm">“{f.text}”</p>
              )}
              {f.status === "open" && <SuSikayetIslemleri id={f.id} hedefVar={!!f.user} eylemFn={suTespitEylemi} silEtiketi="Mesajı sil" />}
            </Kart>
          ))}
        </div>
      )}
    </div>
  );
}
