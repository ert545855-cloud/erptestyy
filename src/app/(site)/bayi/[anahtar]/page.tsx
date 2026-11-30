import Link from "next/link";
import { notFound } from "next/navigation";
import { Search } from "lucide-react";
import { tl } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";
import { bayiKatalogu, bayiOzeti } from "@/modules/bayi/servis";
import { onlineTahsilatVar } from "@/modules/tahsilat/servis";
import { bayiBul, bayiVt } from "./veri";
import { BayiKatalog } from "./sepet";
import { bayiBakiyeOdeEylemi, bayiGirisKaydet } from "./eylemler";

export const metadata = { title: "Bayi siparişi", robots: { index: false, follow: false } };

const DURUM: Record<string, string> = { taslak: "Onay bekliyor", onaylandi: "Onaylandı", donusturuldu: "İşlendi", iptal: "İptal" };

/** Bayiye özel, girişsiz sipariş ve hesap ekranı (bağlantı anahtarı yetkidir) */
export default async function BayiPortali({ params, searchParams }: { params: Promise<{ anahtar: string }>; searchParams: Promise<{ s?: string; q?: string; sayfa?: string }> }) {
  const { anahtar } = await params;
  const q = await searchParams;
  const v = await bayiBul(anahtar);
  if (!v) notFound();
  const sekme = q.s === "hesap" ? "hesap" : "katalog";
  const sayfa = Math.max(1, Number(q.sayfa) || 1);
  const veri = await bayiVt(v.b, async (tx) => ({
    katalog: sekme === "katalog" ? await bayiKatalogu(tx, v.b, { q: q.q ?? "", sayfa }) : null,
    ozet: sekme === "hesap" ? await bayiOzeti(tx, v.b) : null,
    online: sekme === "hesap" ? await onlineTahsilatVar(tx) : false,
  }));
  await bayiGirisKaydet(anahtar).catch(() => undefined);
  const yol = `/bayi/${anahtar}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {v.firma.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={v.firma.logoUrl} alt="" className="h-10 w-10 rounded-lg object-contain" />
          ) : (
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary/15 font-semibold text-primary">{v.firma.ad.slice(0, 1)}</span>
          )}
          <div>
            <div className="font-semibold">{v.firma.ad} · Bayi</div>
            <div className="text-xs text-muted-foreground">
              {v.unvan}
              {v.b.iskontoX100 > 0 && ` · %${(v.b.iskontoX100 / 100).toLocaleString("tr-TR")} bayi iskontosu`}
            </div>
          </div>
        </div>
        <nav className="flex gap-1 rounded-lg border p-1 text-sm">
          <Link href={yol} className={`rounded-md px-3 py-1.5 ${sekme === "katalog" ? "bg-primary text-primary-foreground" : ""}`}>
            Sipariş ver
          </Link>
          <Link href={`${yol}?s=hesap`} className={`rounded-md px-3 py-1.5 ${sekme === "hesap" ? "bg-primary text-primary-foreground" : ""}`}>
            Hesabım
          </Link>
        </nav>
      </header>

      {veri.katalog && (
        <>
          <form className="relative mb-4">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input name="q" defaultValue={q.q ?? ""} placeholder="Ürün adı, stok kodu ya da barkod" className="h-11 w-full rounded-lg border bg-background pl-9 pr-3 text-sm" />
          </form>
          <BayiKatalog anahtar={anahtar} urunler={veri.katalog.urunler} iskonto={v.b.iskontoX100} minKurus={v.b.minSiparisKurus} />
          <div className="mt-4 flex justify-center gap-3 text-sm">
            {sayfa > 1 && <Link href={`${yol}?q=${encodeURIComponent(q.q ?? "")}&sayfa=${sayfa - 1}`} className="rounded-md border px-3 py-1.5">← Önceki</Link>}
            {veri.katalog.dahaVar && <Link href={`${yol}?q=${encodeURIComponent(q.q ?? "")}&sayfa=${sayfa + 1}`} className="rounded-md border px-3 py-1.5">Sonraki →</Link>}
          </div>
        </>
      )}

      {veri.ozet && (
        <div className="space-y-4">
          <div className="rounded-xl border p-5">
            <div className="text-sm text-muted-foreground">Güncel bakiye</div>
            <div className="text-3xl font-bold tabular-nums">{tl(Math.abs(veri.ozet.bakiyeKurus))}</div>
            <div className="text-xs text-muted-foreground">{veri.ozet.bakiyeKurus > 0 ? "borcunuz" : veri.ozet.bakiyeKurus < 0 ? "alacağınız" : "hesabınız kapalı"}</div>
            {veri.online && veri.ozet.bakiyeKurus >= 100 && (
              <form action={bayiBakiyeOdeEylemi} className="mt-3">
                <input type="hidden" name="anahtar" value={anahtar} />
                <button type="submit" className="h-10 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">
                  Bakiyeyi kartla öde
                </button>
              </form>
            )}
          </div>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-3">Tarih</th>
                  <th className="p-3">Belge</th>
                  <th className="p-3">Durum</th>
                  <th className="p-3 text-right">Tutar</th>
                </tr>
              </thead>
              <tbody>
                {veri.ozet.siparisler.map((s) => (
                  <tr key={s.id} className="border-t">
                    <td className="p-3">{tarihYazi(s.tarih)}</td>
                    <td className="p-3">
                      {s.tur === "fatura" ? "Fatura" : "Sipariş"} {s.belgeNo}
                    </td>
                    <td className="p-3">{DURUM[s.durum] ?? s.durum}</td>
                    <td className="p-3 text-right tabular-nums">{tl(s.toplam)}</td>
                  </tr>
                ))}
                {veri.ozet.siparisler.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-muted-foreground">Henüz siparişiniz yok.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="mt-8 text-center text-xs text-muted-foreground">Bu sayfa size özeldir; bağlantıyı başkalarıyla paylaşmayın.</p>
    </div>
  );
}
