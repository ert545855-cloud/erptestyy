import { env } from "@/lib/env";
import { swipeup, swipeupAcikMi, type SuDogrulama } from "@/modules/swipeup/istemci";
import { Kart, Rozet } from "@/components/ui";
import { suDogrulamaEylemi } from "../eylemler";
import { SuKararFormu } from "../islemler";
import { DurumSekmeleri, suTaban } from "../durum-sekmeleri";
import { guvenli, SuHata, zaman } from "../yardimci";

export const dynamic = "force-dynamic";
export const metadata = { title: "SwipeUp profil doğrulama" };

/** SwipeUp medya adresleri göreli (/media/...) ve imzalı gelir; SwipeUp alan adıyla tamamlanır */
const medya = (u?: string | null) => (u && u.startsWith("/") ? `${env().SWIPEUP_URL.replace(/\/$/, "")}${u}` : u || null);

export default async function SwipeUpDogrulama({ searchParams }: { searchParams: Promise<{ durum?: string }> }) {
  if (!swipeupAcikMi()) return null;
  const durum = (await searchParams).durum === "all" ? "all" : "pending";
  const r = await guvenli(() => swipeup<SuDogrulama[]>(`verifications?status=${durum}`));
  return (
    <div className="space-y-4">
      <DurumSekmeleri taban={suTaban("/dogrulama")} secili={durum} secenekler={[["pending", "Bekleyen"], ["all", "Tümü"]]} />
      {r.hata !== null ? (
        <SuHata mesaj={r.hata} />
      ) : r.veri.length === 0 ? (
        <Kart className="px-5 py-10 text-center text-sm text-muted-foreground">Bekleyen doğrulama başvurusu yok.</Kart>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {r.veri.map((v) => (
            <Kart key={v.id} className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">@{v.user?.username ?? "?"}</span>
                <Rozet tur={v.status === "pending" ? "uyari" : v.status === "approved" ? "basari" : "tehlike"}>
                  {v.status === "pending" ? "Bekliyor" : v.status === "approved" ? "Onaylandı" : "Reddedildi"}
                </Rozet>
                <span className="text-xs text-muted-foreground">{zaman(v.at)}</span>
              </div>
              <p className="text-xs text-muted-foreground">İstenen poz: {v.poseInfo?.text ?? "—"}</p>
              <div className="grid grid-cols-2 gap-2">
                <figure>
                  {medya(v.selfie) ? (
                    <img src={medya(v.selfie)!} alt="Doğrulama fotoğrafı" referrerPolicy="no-referrer" className="aspect-square w-full rounded-xl border object-cover" />
                  ) : (
                    <div className="grid aspect-square place-items-center rounded-xl border text-xs text-muted-foreground">Fotoğraf yok</div>
                  )}
                  <figcaption className="mt-1 text-center text-xs text-muted-foreground">Doğrulama fotoğrafı</figcaption>
                </figure>
                <figure>
                  {medya(v.user?.avatar) ? (
                    <img src={medya(v.user?.avatar)!} alt="Profil fotoğrafı" referrerPolicy="no-referrer" className="aspect-square w-full rounded-xl border object-cover" />
                  ) : (
                    <div className="grid aspect-square place-items-center rounded-xl border text-xs text-muted-foreground">Profil fotoğrafı yok</div>
                  )}
                  <figcaption className="mt-1 text-center text-xs text-muted-foreground">Profil fotoğrafı</figcaption>
                </figure>
              </div>
              {v.status === "pending" && (
                <SuKararFormu id={v.id} eylem={suDogrulamaEylemi} olumlu="Doğrula" olumsuz="Reddet" olumluDeger="onayla" olumsuzDeger="reddet" notYeri="Red sebebi (isteğe bağlı)" />
              )}
            </Kart>
          ))}
        </div>
      )}
    </div>
  );
}
