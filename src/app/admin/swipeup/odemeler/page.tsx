import { swipeup, swipeupAcikMi, type SuOdeme } from "@/modules/swipeup/istemci";
import { Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, Rozet } from "@/components/ui";
import { suOdemeEylemi } from "../eylemler";
import { SuKararFormu } from "../islemler";
import { guvenli, SuHata, zaman } from "../yardimci";

export const dynamic = "force-dynamic";
export const metadata = { title: "SwipeUp kazanç ödemeleri" };

const tl = (n: number) => `${n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;

export default async function SwipeUpOdemeler() {
  if (!swipeupAcikMi()) return null;
  const r = await guvenli(() =>
    swipeup<{ coinTL: number; items: SuOdeme[]; earners: { id: string; username: string; name: string; balance: number; total: number; balanceTL: number }[] }>("payouts"),
  );
  if (r.hata !== null) return <SuHata mesaj={r.hata} />;
  const bekleyen = r.veri.items.filter((p) => p.status === "pending");
  const gecmis = r.veri.items.filter((p) => p.status !== "pending").slice(0, 30);
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Kart>
          <KartBaslik>
            <KartAdi>Bekleyen ödeme talepleri</KartAdi>
            <KartAciklama>Yayıncı/falcı kazançları ve Store satıcı ödemeleri. Ödemeyi bankadan yaptıktan sonra "Ödendi" deyin; reddedilirse tutar bakiyeye döner.</KartAciklama>
          </KartBaslik>
          <KartIcerik>
            {bekleyen.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Bekleyen talep yok.</p>
            ) : (
              <ul className="divide-y">
                {bekleyen.map((p) => (
                  <li key={p.id} className="space-y-2 py-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium">@{p.user?.username ?? "?"}</span>
                      <Rozet tur="gri">{p.kind === "store" ? "Store satıcısı" : "Kazanç"}</Rozet>
                      {!!p.refundReview && <Rozet tur="tehlike">İade incelemesi var</Rozet>}
                      <span className="ml-auto font-semibold tabular-nums">{tl(p.amount)}</span>
                    </div>
                    <p className="font-mono text-xs text-muted-foreground">
                      {p.name ? `${p.name} · ` : ""}
                      {p.iban ?? "IBAN yok"} · {zaman(p.at)}
                    </p>
                    <SuKararFormu id={p.id} eylem={suOdemeEylemi} olumlu="Ödendi" olumsuz="Reddet" olumluDeger="odendi" olumsuzDeger="reddet" />
                  </li>
                ))}
              </ul>
            )}
          </KartIcerik>
        </Kart>
        <Kart>
          <KartBaslik>
            <KartAdi>Son sonuçlananlar</KartAdi>
          </KartBaslik>
          <KartIcerik>
            <ul className="divide-y text-sm">
              {gecmis.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span>@{p.user?.username ?? "?"}</span>
                  <Rozet tur={p.status === "paid" ? "basari" : "tehlike"}>{p.status === "paid" ? "Ödendi" : "Reddedildi"}</Rozet>
                  <span className="text-xs text-muted-foreground">{zaman(p.at)}</span>
                  <span className="ml-auto tabular-nums">{tl(p.amount)}</span>
                </li>
              ))}
              {gecmis.length === 0 && <li className="py-2 text-muted-foreground">Kayıt yok.</li>}
            </ul>
          </KartIcerik>
        </Kart>
      </div>
      <Kart>
        <KartBaslik>
          <KartAdi>En çok kazananlar</KartAdi>
          <KartAciklama>1 jeton = {r.veri.coinTL} ₺</KartAciklama>
        </KartBaslik>
        <KartIcerik>
          <ul className="divide-y text-sm">
            {r.veri.earners.slice(0, 15).map((e) => (
              <li key={e.id} className="flex justify-between gap-2 py-2">
                <span className="truncate">@{e.username}</span>
                <span className="text-right tabular-nums text-muted-foreground">
                  bakiye {tl(e.balanceTL)}
                  <br />
                  <span className="text-xs">toplam {e.total.toLocaleString("tr-TR")} jeton</span>
                </span>
              </li>
            ))}
            {r.veri.earners.length === 0 && <li className="py-2 text-muted-foreground">Henüz kazanan yok.</li>}
          </ul>
        </KartIcerik>
      </Kart>
    </div>
  );
}
