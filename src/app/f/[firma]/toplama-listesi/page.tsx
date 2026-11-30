import { z } from "zod";
import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { hazirlikListesi, toplamaListesi } from "@/modules/hazirlik/servis";
import { YazdirDugmesi } from "./yazdir-dugmesi";

export const metadata = { title: "Toplama listesi" };

/** Yazdırılabilir toplama listesi + sipariş başına paket fişleri */
export default async function Yazdir({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ idler?: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "satis");
  const istenen = new Set(z.array(z.string().uuid()).catch([]).parse((await searchParams).idler?.split(",").slice(0, 200) ?? []));
  const tum = await kiraciOku(k, (tx) => hazirlikListesi(tx));
  const siparisler = tum.filter((s) => istenen.has(s.id));
  const toplama = toplamaListesi(siparisler);
  const simdi = new Date().toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" });
  return (
    <div className="mx-auto max-w-3xl space-y-6 bg-white p-6 text-black print:max-w-none print:p-0">
      <div className="flex items-center justify-between print:hidden">
        <p className="text-sm text-neutral-600">{siparisler.length} sipariş</p>
        <YazdirDugmesi />
      </div>
      <section>
        <h1 className="text-xl font-bold">Toplama listesi</h1>
        <p className="text-sm">
          {k.firma.ad} · {simdi} · {siparisler.length} sipariş · {toplama.reduce((t, x) => t + x.miktar, 0).toLocaleString("tr-TR")} adet
        </p>
        <table className="mt-3 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-black text-left">
              <th className="w-8 py-1">✓</th>
              <th className="py-1">Stok kodu</th>
              <th className="py-1">Ürün</th>
              <th className="py-1">Barkod</th>
              <th className="py-1 text-right">Adet</th>
              <th className="py-1 text-right">Sipariş</th>
            </tr>
          </thead>
          <tbody>
            {toplama.map((x, i) => (
              <tr key={i} className="border-b border-neutral-300">
                <td className="py-1.5">☐</td>
                <td className="py-1.5 font-mono">{x.stokKodu ?? "—"}</td>
                <td className="py-1.5">{x.ad}</td>
                <td className="py-1.5 font-mono text-xs">{x.barkod ?? ""}</td>
                <td className="py-1.5 text-right text-base font-bold tabular-nums">{x.miktar.toLocaleString("tr-TR")}</td>
                <td className="py-1.5 text-right tabular-nums">{x.siparis}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {siparisler.map((s) => (
        <section key={s.id} className="break-inside-avoid border-t-2 border-dashed border-neutral-400 pt-4 print:break-before-page">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-bold">Paket fişi · #{s.no}</h2>
            <span className="text-sm">{s.kanal}</span>
          </div>
          <p className="text-sm">{s.musteri}</p>
          <ul className="mt-2 text-sm">
            {s.satirlar.map((x, i) => (
              <li key={i} className="flex justify-between border-b border-neutral-200 py-1">
                <span>
                  ☐ {x.ad} <span className="font-mono text-xs">{x.stokKodu}</span>
                </span>
                <b className="tabular-nums">× {x.miktar.toLocaleString("tr-TR")}</b>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
