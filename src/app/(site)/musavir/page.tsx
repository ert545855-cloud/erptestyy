import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, eq, isNull } from "drizzle-orm";
import { Download } from "lucide-react";
import { kiraciIslemi, sistemIslemi } from "@/db";
import { firmalar, rolIzinleri, roller, uyelikler } from "@/db/schema";
import { auth } from "@/lib/auth";
import { firmaAdresi } from "@/lib/adresler";
import { tl } from "@/lib/para";
import { bugunIso } from "@/lib/tarih";
import { kdvOzeti } from "@/modules/raporlar/ay-sonu";

export const dynamic = "force-dynamic";

export const metadata = { title: "Müşavir portalı", robots: { index: false } };

/**
 * Mali müşavir portalı: giriş yapan kullanıcının muhasebe (salt okunur) rolüyle üye olduğu tüm firmalar,
 * seçilen ayın KDV ön hesabı ve ay sonu paketleri tek ekranda.
 */
export default async function MusavirPortali({ searchParams }: { searchParams: Promise<{ ay?: string }> }) {
  const o = await auth().api.getSession({ headers: await headers() });
  if (!o) redirect("/giris?donus=/musavir");
  const bugun = bugunIso();
  const [y, m] = bugun.split("-").map(Number) as [number, number];
  const gecen = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const q = (await searchParams).ay ?? "";
  const ay = /^\d{4}-(0[1-9]|1[0-2])$/.test(q) ? q : gecen;

  const uyelikListesi = await sistemIslemi((tx) =>
    tx
      .select({ firmaId: firmalar.id, ad: firmalar.ad, slug: firmalar.altAlanAdi, vergiNo: firmalar.vergiNo, rolKod: roller.kod, durum: firmalar.durum })
      .from(uyelikler)
      .innerJoin(firmalar, eq(firmalar.id, uyelikler.firmaId))
      .innerJoin(roller, eq(roller.id, uyelikler.rolId))
      // Yalnız raporları dışa aktarabilen roller (müşavir, sahip, yönetici, eşdeğer özel roller)
      .innerJoin(rolIzinleri, and(eq(rolIzinleri.rolId, roller.id), eq(rolIzinleri.modul, "raporlar"), eq(rolIzinleri.eylem, "disa_aktar")))
      .where(and(eq(uyelikler.kullaniciId, o.user.id), eq(uyelikler.aktif, true), isNull(firmalar.deletedAt)))
      .orderBy(asc(firmalar.ad)),
  );
  // Her firmanın verisi kendi kiracı bağlamında (RLS altında) okunur
  const satirlar = await Promise.all(
    uyelikListesi.map(async (f) => {
      try {
        const kdv = await kiraciIslemi({ firmaId: f.firmaId, kullaniciId: o.user.id }, (tx) => kdvOzeti(tx, ay));
        return { ...f, kdv, hata: null as string | null };
      } catch {
        return { ...f, kdv: null, hata: "okunamadı" };
      }
    }),
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Müşavir portalı</h1>
          <p className="text-sm text-muted-foreground">{o.user.name} · erişiminiz olan {satirlar.length} firma</p>
        </div>
        <form className="flex items-end gap-2">
          <input type="month" name="ay" defaultValue={ay} aria-label="Ay" className="h-10 rounded-md border bg-background px-3 text-sm" />
          <button type="submit" className="h-10 rounded-md border px-4 text-sm">Göster</button>
        </form>
      </div>
      <div className="relative w-full overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="p-3">Firma</th>
              <th className="p-3 text-right">Satış matrahı</th>
              <th className="p-3 text-right">Hesaplanan KDV</th>
              <th className="p-3 text-right">İndirilecek KDV</th>
              <th className="p-3 text-right">Ödenecek / devreden</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {satirlar.map((f) => (
              <tr key={f.firmaId} className="border-t">
                <td className="p-3">
                  <Link href={firmaAdresi(f.slug)} className="font-medium hover:underline">
                    {f.ad}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    {f.vergiNo ? `VKN ${f.vergiNo} · ` : ""}
                    {f.rolKod === "muhasebe" ? "Müşavir erişimi" : "Kullanıcı"}
                    {f.durum !== "aktif" ? " · salt okunur" : ""}
                  </div>
                </td>
                {f.kdv ? (
                  <>
                    <td className="p-3 text-right tabular-nums">{tl(f.kdv.satis.reduce((t, x) => t + x.matrahKurus, 0))}</td>
                    <td className="p-3 text-right tabular-nums">{tl(f.kdv.hesaplanan)}</td>
                    <td className="p-3 text-right tabular-nums">{tl(f.kdv.indirilecek)}</td>
                    <td className={`p-3 text-right font-medium tabular-nums ${f.kdv.fark < 0 ? "text-success" : ""}`}>
                      {tl(Math.abs(f.kdv.fark))} <span className="text-xs text-muted-foreground">{f.kdv.fark >= 0 ? "ödenecek" : "devreden"}</span>
                    </td>
                  </>
                ) : (
                  <td colSpan={4} className="p-3 text-center text-muted-foreground">
                    {f.hata}
                  </td>
                )}
                <td className="p-3 text-right">
                  <a
                    href={`/api/ay-sonu?firma=${encodeURIComponent(f.slug)}&ay=${ay}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs hover:bg-muted"
                  >
                    <Download className="h-3.5 w-3.5" /> Paket
                  </a>
                </td>
              </tr>
            ))}
            {satirlar.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted-foreground">
                  Henüz bir firmaya erişiminiz yok. Müşterileriniz sizi Ayarlar → Mali müşavir sayfasından davet edebilir.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">KDV tutarları onaylı faturalardan ön hesaptır; tevkifat, istisna ve önceki dönem devri dahil değildir.</p>
    </div>
  );
}
