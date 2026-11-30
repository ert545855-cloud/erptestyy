import { swipeup, swipeupAcikMi, type SuSiparis } from "@/modules/swipeup/istemci";
import { Istatistik, Kart, Rozet } from "@/components/ui";
import { suSiparisEylemi } from "../eylemler";
import { SuKararFormu } from "../islemler";
import { DurumSekmeleri, suTaban } from "../durum-sekmeleri";
import { guvenli, SuHata, zaman } from "../yardimci";

export const dynamic = "force-dynamic";
export const metadata = { title: "SwipeUp siparişleri" };

const DURUM: Record<string, [string, "uyari" | "basari" | "tehlike" | "gri" | "varsayilan"]> = {
  pending: ["Ödeme bekleniyor", "gri"],
  paid: ["Ödendi bildirildi", "uyari"],
  approved: ["Onaylandı", "basari"],
  rejected: ["Reddedildi", "tehlike"],
  refunded: ["İade edildi", "tehlike"],
};
const tl = (n: number) => `${n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;

export default async function SwipeUpSiparisler({ searchParams }: { searchParams: Promise<{ durum?: string }> }) {
  if (!swipeupAcikMi()) return null;
  const d = (await searchParams).durum;
  const durum = ["all", "approved", "rejected", "store", "havale"].includes(d ?? "") ? d! : "open";
  const r = await guvenli(() =>
    swipeup<{ items: SuSiparis[]; monthTotal: number; monthCount: number; monthBy: Record<string, number> }>(`orders?status=${durum}`),
  );
  return (
    <div className="space-y-4">
      {r.hata === null && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Istatistik etiket="Bu ay onaylanan" deger={tl(r.veri.monthTotal)} alt={`${r.veri.monthCount} sipariş`} />
          <Istatistik etiket="Havale" deger={tl(r.veri.monthBy.havale ?? 0)} />
          <Istatistik etiket="App Store" deger={tl(r.veri.monthBy.apple ?? 0)} />
          <Istatistik etiket="Google Play" deger={tl(r.veri.monthBy.google ?? 0)} />
        </div>
      )}
      <DurumSekmeleri
        taban={suTaban("/siparisler")}
        secili={durum}
        secenekler={[
          ["open", "Bekleyen"],
          ["approved", "Onaylanan"],
          ["rejected", "Reddedilen"],
          ["havale", "Havale"],
          ["store", "Mağaza içi"],
          ["all", "Tümü"],
        ]}
      />
      {r.hata !== null ? (
        <SuHata mesaj={r.hata} />
      ) : r.veri.items.length === 0 ? (
        <Kart className="px-5 py-10 text-center text-sm text-muted-foreground">Sipariş yok.</Kart>
      ) : (
        <Kart>
          <ul className="divide-y">
            {r.veri.items.map((o) => {
              const [ad, tur] = DURUM[o.status] ?? [o.status, "gri"];
              return (
                <li key={o.id} className="space-y-2 px-5 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono text-xs text-muted-foreground">{o.code}</span>
                    <span className="font-medium">{o.title}</span>
                    <Rozet tur={tur}>{ad}</Rozet>
                    <Rozet tur="gri">{o.channel === "apple" ? "App Store" : o.channel === "google" ? "Google Play" : "Havale"}</Rozet>
                    {o.test && <Rozet tur="uyari">Test</Rozet>}
                    <span className="ml-auto font-semibold tabular-nums">{tl(o.amount)}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {o.user ? `@${o.user.username}` : "silinmiş hesap"} · {zaman(o.at)}
                    {o.sender ? ` · gönderen: ${o.sender}` : ""}
                    {o.note ? ` · not: ${o.note}` : ""}
                  </p>
                  {["pending", "paid"].includes(o.status) && !o.channel && (
                    <SuKararFormu
                      id={o.id}
                      eylem={suSiparisEylemi}
                      olumlu="Ödeme geldi, onayla"
                      olumsuz="Reddet"
                      olumluDeger="onayla"
                      olumsuzDeger="reddet"
                      notYeri="Not (reddederken kullanıcıya gösterilir)"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </Kart>
      )}
    </div>
  );
}
