import { swipeup, swipeupAcikMi, type SuKullanici } from "@/modules/swipeup/istemci";
import { Dugme, Girdi, Kart, Rozet, Secim } from "@/components/ui";
import { SuKullaniciIslemleri } from "../islemler";
import { guvenli, SuHata, zaman } from "../yardimci";

export const dynamic = "force-dynamic";
export const metadata = { title: "SwipeUp kullanıcıları" };

const DURUM = { active: ["Aktif", "basari"], suspended: ["Askıda", "uyari"], banned: ["Yasaklı", "tehlike"] } as const;

export default async function SwipeUpKullanicilar({ searchParams }: { searchParams: Promise<{ q?: string; durum?: string }> }) {
  if (!swipeupAcikMi()) return null;
  const s = await searchParams;
  const q = (s.q ?? "").trim().slice(0, 60);
  const durum = ["active", "banned", "suspended"].includes(s.durum ?? "") ? s.durum! : "all";
  const r = await guvenli(() =>
    swipeup<{ total: number; items: SuKullanici[] }>(`users?${new URLSearchParams({ q: q.toLowerCase(), status: durum })}`),
  );

  return (
    <div className="space-y-4">
      <form className="flex flex-wrap gap-2">
        <Girdi name="q" defaultValue={q} placeholder="Kullanıcı adı, ad ya da e-posta" className="w-72" />
        <Secim name="durum" defaultValue={durum} className="w-40" aria-label="Durum">
          <option value="all">Tümü</option>
          <option value="active">Aktif</option>
          <option value="suspended">Askıda</option>
          <option value="banned">Yasaklı</option>
        </Secim>
        <Dugme type="submit" tur="cerceve">
          Ara
        </Dugme>
      </form>
      {r.hata !== null ? (
        <SuHata mesaj={r.hata} />
      ) : (
        <Kart>
          <p className="border-b px-5 py-3 text-sm text-muted-foreground">
            {r.veri.total.toLocaleString("tr-TR")} kullanıcı{r.veri.total > r.veri.items.length ? ` · ilk ${r.veri.items.length} gösteriliyor` : ""}
          </p>
          {r.veri.items.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">Sonuç yok.</p>
          ) : (
            <ul className="divide-y">
              {r.veri.items.map((u) => {
                const [dAd, dTur] = DURUM[u.status] ?? DURUM.active;
                return (
                  <li key={u.id} className="flex flex-wrap items-start gap-4 px-5 py-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border bg-primary/10 font-semibold text-primary">
                      {(u.name || u.username).charAt(0).toLocaleUpperCase("tr-TR")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        {u.name} <span className="font-normal text-muted-foreground">@{u.username}</span>
                        <Rozet tur={dTur}>{dAd}</Rozet>
                        {u.plus && <Rozet>SwipeUp+</Rozet>}
                        {u.verified && <Rozet tur="basari">Doğrulanmış</Rozet>}
                        {u.online && <Rozet tur="basari">Çevrimiçi</Rozet>}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {[u.age ? `${u.age} yaş` : null, u.city, `katıldı ${zaman(u.createdAt)}`, `son görülme ${zaman(u.lastSeen)}`].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {u.posts} gönderi · {u.matches} eşleşme · {u.coins} jeton ·{" "}
                        <span className={u.reports ? "font-medium text-destructive" : ""}>{u.reports} şikayet</span>
                      </p>
                      {u.status !== "active" && (
                        <p className="mt-1 text-xs text-destructive">
                          {u.banReason || "Sebep belirtilmemiş"}
                          {u.bannedUntil ? ` · ${zaman(u.bannedUntil)} tarihine kadar` : ""}
                        </p>
                      )}
                    </div>
                    {u.role === "official" || u.role === "falci" ? (
                      <Rozet tur="gri">{u.role === "official" ? "Resmi hesap" : "Falcı hesabı"} · SwipeUp panelinden yönetilir</Rozet>
                    ) : (
                      <SuKullaniciIslemleri id={u.id} durum={u.status} ad={u.username} />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Kart>
      )}
    </div>
  );
}
