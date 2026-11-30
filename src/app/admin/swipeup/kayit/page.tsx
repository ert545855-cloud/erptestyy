import { swipeup, swipeupAcikMi, type SuIslemKaydi } from "@/modules/swipeup/istemci";
import { Kart } from "@/components/ui";
import { guvenli, SuHata, zaman } from "../yardimci";

export const dynamic = "force-dynamic";
export const metadata = { title: "SwipeUp işlem kaydı" };

export default async function SwipeUpKayit() {
  if (!swipeupAcikMi()) return null;
  const r = await guvenli(() => swipeup<SuIslemKaydi[]>("audit"));
  if (r.hata !== null) return <SuHata mesaj={r.hata} />;
  return (
    <Kart>
      <p className="border-b px-5 py-3 text-sm text-muted-foreground">Panel ve ERP üzerinden yapılan son {r.veri.length} yönetim işlemi</p>
      <ul className="divide-y text-sm">
        {r.veri.map((x) => (
          <li key={x.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-2.5">
            <span className="w-36 shrink-0 text-xs tabular-nums text-muted-foreground">{zaman(x.at)}</span>
            <span className={`font-medium ${x.admin.startsWith("erp-kopru") ? "text-primary" : ""}`}>{x.admin}</span>
            <span>{x.action}</span>
            {x.targetUser?.username && <span className="text-muted-foreground">@{x.targetUser.username}</span>}
            {x.detail && <span className="min-w-0 flex-1 truncate text-muted-foreground">— {x.detail}</span>}
          </li>
        ))}
      </ul>
    </Kart>
  );
}
