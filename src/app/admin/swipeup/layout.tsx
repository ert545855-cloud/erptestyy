import Link from "next/link";
import { env } from "@/lib/env";
import { swipeupAcikMi } from "@/modules/swipeup/istemci";
import { Uyari } from "@/components/ui";
import { superAdminGerekli } from "../yetki";

export const metadata = { title: "SwipeUp" };

export default async function SwipeUpYerlesimi({ children }: { children: React.ReactNode }) {
  await superAdminGerekli();
  const t = env().TENANT_MODE === "subdomain" ? "/swipeup" : "/admin/swipeup";
  const bolumler = [
    ["", "Genel bakış"],
    ["/kullanicilar", "Kullanıcılar"],
    ["/sikayetler", "Şikayetler"],
    ["/duyuru", "Bildirim gönder"],
    ["/kayit", "İşlem kaydı"],
  ] as const;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">SwipeUp yönetimi</h1>
          <p className="text-sm text-muted-foreground">
            {env().SWIPEUP_URL.replace(/^https?:\/\//, "")} · işlemler SwipeUp işlem kaydına adınızla düşer
          </p>
        </div>
        <nav className="flex flex-wrap gap-1 rounded-full border p-1 text-sm">
          {bolumler.map(([yol, ad]) => (
            <Link key={yol} href={`${t}${yol}`} className="rounded-full px-3 py-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground">
              {ad}
            </Link>
          ))}
        </nav>
      </div>
      {swipeupAcikMi() ? (
        children
      ) : (
        <Uyari tur="hata">
          SwipeUp bağlantısı kurulmamış. Sunucu ortam değişkenlerine <code>SWIPEUP_KOPRU_ANAHTARI</code> eklenmeli.
        </Uyari>
      )}
    </div>
  );
}
