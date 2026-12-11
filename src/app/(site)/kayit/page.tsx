import type { Metadata } from "next";
import { env } from "@/lib/env";

import { KayitFormu } from "./kayit-formu";

export const metadata: Metadata = { title: "Mağazanı kur" };
export const dynamic = "force-dynamic";

const ADIMLAR = [
  { b: "Hesabını aç", m: "Firma adresin, deponun ve kasan hazırlanır." },
  { b: "Paketini seç", m: "Kartla öde; yıllıkta iki ay bizden." },
  { b: "Kullanacaklarını işaretle", m: "Satış sitesi, pazaryerleri, arıza takibi… Gerisi menüde görünmez." },
];

export default async function KayitSayfasi({ searchParams }: { searchParams: Promise<{ magaza?: string; taslak?: string; davet?: string }> }) {
  const e = env();
  const { magaza, taslak, davet } = await searchParams;
  return (
    <div className="grid grid-cols-1 min-h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_1.1fr]">
      <aside className="kayit-afisi relative overflow-hidden px-6 py-10 text-white sm:px-10 lg:py-16">
        <div className="relative max-w-md">
          <h1 className="baslik text-4xl font-extrabold leading-tight sm:text-5xl">Mağazanı birkaç dakikada kur</h1>
          <ol className="mt-8 hidden space-y-5 sm:block">
            {ADIMLAR.map((a, i) => (
              <li key={a.b} className="flex gap-4">
                <span className="baslik grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[color:var(--safran)] font-bold text-[#14201c]">{i + 1}</span>
                <div>
                  <p className="font-semibold">{davet && i===1 ? "Bir ay ücretsiz kullan" : a.b}</p>
                  <p className="text-sm text-white/70">{davet && i===1 ? "Davetinle kaydol. Deneme süresince kart gerekmez." : a.m}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-10 hidden max-w-sm text-sm text-white/70 lg:block">
            Verilerin yalnız sana aittir, diğer firmalar göremez. İstediğin an tamamını Excel olarak indirebilirsin.
          </p>
        </div>
      </aside>
      <div className="flex min-w-0 justify-center px-4 py-10 sm:px-8 lg:py-16">
        <div className="w-full min-w-0 max-w-lg">
          <KayitFormu davet={davet} taslakli={taslak==="1"} kokAlan={e.ROOT_DOMAIN} yolModu={e.TENANT_MODE !== "subdomain"} baslangicAdi={magaza?.slice(0, 60)} />
        </div>
      </div>
    </div>
  );
}
