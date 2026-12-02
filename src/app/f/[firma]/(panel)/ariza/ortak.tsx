import { Rozet } from "@/components/ui";
import { ACIK_DURUMLAR, DURUMLAR, ONCELIKLER, type Durum, type Oncelik } from "@/modules/ariza/sema";

const ONCELIK_TUR = { acil: "tehlike", yuksek: "uyari", normal: "varsayilan", dusuk: "gri" } as const;
const DURUM_TUR = { acik: "uyari", atandi: "varsayilan", islemde: "varsayilan", beklemede: "gri", cozuldu: "basari", kapandi: "gri", iptal: "gri" } as const;

export function OncelikRozet({ o }: { o: string }) {
  return <Rozet tur={ONCELIK_TUR[o as Oncelik] ?? "gri"}>{ONCELIKLER[o as Oncelik] ?? o}</Rozet>;
}

export function DurumRozet({ d }: { d: string }) {
  return <Rozet tur={DURUM_TUR[d as Durum] ?? "gri"}>{DURUMLAR[d as Durum] ?? d}</Rozet>;
}

/** "3 sa 20 dk kaldı" / "1 gün 2 sa gecikti" */
export function sureYazisi(ms: number): string {
  const dk = Math.round(Math.abs(ms) / 60_000);
  const gun = Math.floor(dk / 1440);
  const sa = Math.floor((dk % 1440) / 60);
  const d = dk % 60;
  const p = gun ? `${gun} gün${sa ? ` ${sa} sa` : ""}` : sa ? `${sa} sa${d ? ` ${d} dk` : ""}` : `${d} dk`;
  return ms >= 0 ? `${p} kaldı` : `${p} gecikti`;
}

export function SlaYazisi({ hedef, durum }: { hedef: Date | null; durum: string }) {
  if (!hedef || !ACIK_DURUMLAR.includes(durum as Durum)) return null;
  const kalan = hedef.getTime() - Date.now();
  const renk = kalan < 0 ? "text-destructive font-medium" : kalan < 2 * 3600_000 ? "text-warning font-medium" : "text-muted-foreground";
  return <span className={`text-xs ${renk}`}>{sureYazisi(kalan)}</span>;
}
