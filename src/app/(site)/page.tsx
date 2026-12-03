import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Check, Wrench, Receipt, Store, Package } from "lucide-react";
import { sistemIslemi } from "@/db";
import { paketler } from "@/db/schema";
import { tl } from "@/lib/para";
import { AlanAdiOrnegi, Kupa, MagazaSahnesi, Tabak, Vazo } from "./gorseller";

export const dynamic = "force-dynamic";

const AKIS = [
  { b: "Müşteri sitenden alır", m: "Kendi alan adındaki mağazada kartla öder; iyzico tahsilatı doğrudan senin hesabına geçer." },
  { b: "Sipariş panele düşer", m: "Sipariş ERP satış belgesine kaydedilir, mağazaya ayrılan stok güncellenir ve müşteriye onay e-postası hazırlanır." },
  { b: "Tedarikçiye gider", m: "Ödenmiş siparişin tedarikçi kalemlerini panelden CJdropshipping’e iletirsin." },
  { b: "Kargo durumunu takip et", m: "CJ gönderisinin durumunu sorgular, oluşan kargo takip numarasını panelde görürsün." },
];

const PAZARYERLERI = ["Trendyol", "Hepsiburada", "N11", "Amazon", "Çiçeksepeti", "Pazarama", "Shopify", "WooCommerce"];

export default async function AnaSayfa() {
  const liste = await sistemIslemi((tx) => tx.select().from(paketler).where(eq(paketler.aktif, true)).orderBy(asc(paketler.sira))).catch(() => []);

  return (
    <>
      {/* Giriş */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-[color:var(--turkuaz-acik)]/15 blur-3xl" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:pt-16 lg:grid-cols-[1.1fr_1fr] lg:pb-24">
          <div>
            <h1 className="baslik text-[2.6rem] font-extrabold leading-[1.02] sm:text-6xl lg:text-[3.9rem]">
              Mağazanı aç, stoğunu yönet, siparişi tedarikçine gönder.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
              Kendi alan adında satış sitesi, pazaryeri entegrasyonları ve muhasebesiyle eksiksiz bir ERP. Hepsi tek hesapta, tek fiyata.
            </p>
            <form action="/kayit" className="mt-8 flex max-w-xl flex-col gap-2 sm:flex-row">
              <label className="flex flex-1 items-center rounded-full border-2 border-[color:var(--murekkep)] bg-card pl-5 focus-within:border-[color:var(--turkuaz)] dark:border-[color:var(--border)]">
                <span className="sr-only">Mağazanın adı</span>
                <input name="magaza" placeholder="Mağazanın adı" className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground" maxLength={60} />
                <span className="pr-5 text-sm text-muted-foreground">.com</span>
              </label>
              <button className="h-12 rounded-full bg-[color:var(--safran)] px-7 font-semibold text-[#1c1f4a] transition hover:brightness-105">Mağazanı kur</button>
            </form>
            <Link href="/ornek-magaza" className="mt-4 inline-block font-semibold text-[color:var(--turkuaz)] underline underline-offset-4 dark:text-[color:var(--turkuaz-acik)]">Örnek mağazayı gez</Link>
            <p className="mt-3 text-sm text-muted-foreground">Alan adını kurulumda seçersin; istersen elindeki adresi bağlarsın.</p>
          </div>
          <MagazaSahnesi />
        </div>
      </section>

      {/* Akış: gerçek bir sıra olduğu için numaralı */}
      <section id="nasil" className="cini scroll-mt-16 py-20 text-white">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="baslik max-w-2xl text-3xl font-bold sm:text-4xl">Mağazandan gelen bir sipariş nasıl ilerler?</h2>
          <ol className="mt-12 grid gap-6 md:grid-cols-4">
            {AKIS.map((a, i) => (
              <li key={a.b} className="relative rounded-2xl bg-[#1c1f4a]/80 p-5 ring-1 ring-white/10 backdrop-blur-sm">
                <span className="baslik grid h-10 w-10 place-items-center rounded-full bg-[color:var(--safran)] text-lg font-bold text-[#1c1f4a]">{i + 1}</span>
                <h3 className="baslik mt-4 text-lg font-semibold">{a.b}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/75">{a.m}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Neler var */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="baslik max-w-2xl text-3xl font-bold sm:text-4xl">Satış sitesi, pazaryeri ve muhasebe aynı yerde</h2>
        <div className="mt-10 grid gap-5 lg:grid-cols-6">
          <article className="overflow-hidden rounded-3xl bg-[color:var(--porselen)] p-7 lg:col-span-4">
            <Store className="h-6 w-6 text-[color:var(--turkuaz)] dark:text-[color:var(--turkuaz-acik)]" />
            <h3 className="baslik mt-3 text-2xl font-bold">Kendi satış siten</h3>
            <p className="mt-2 max-w-md text-muted-foreground">
              ERP kataloğundan satacağın ürünleri seçip vitrinde yayınlarsın. Mağaza rengini belirler ve kendi iyzico hesabınla kart ödemesi alırsın.
            </p>
            <div className="mt-6 flex items-end gap-4">
              {[
                { C: Kupa, r: "#1c1f4a" },
                { C: Tabak, r: "#0e7c72" },
                { C: Vazo, r: "#f2a93b" },
              ].map(({ C, r }, i) => (
                <div key={i} className="flex-1 rounded-2xl bg-card p-3 shadow-sm">
                  <div className="mb-3 h-2 w-10 rounded-full" style={{ background: r }} />
                  <C className="mx-auto h-20 w-20 sm:h-28 sm:w-28" />
                </div>
              ))}
            </div>
          </article>

          <article className="rounded-3xl border border-[color:var(--border)] p-7 lg:col-span-2">
            <h3 className="baslik text-2xl font-bold">Alan adını buradan al</h3>
            <p className="mt-2 text-sm text-muted-foreground">Adı ara, öde; sitene bağlanması ve SSL kurulumu kendiliğinden olur.</p>
            <div className="mt-5">
              <AlanAdiOrnegi />
            </div>
          </article>

          <article className="rounded-3xl border border-[color:var(--border)] p-7 lg:col-span-2">
            <Package className="h-6 w-6 text-[color:var(--turkuaz)] dark:text-[color:var(--turkuaz-acik)]" />
            <h3 className="baslik mt-3 text-xl font-bold">Dropshipping</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              ERP ürününü CJ varyantıyla eşleştir, stok miktarını al ve siparişi panelden tedarikçiye ilet.
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-[color:var(--porselen)] p-3">
                <dt className="text-xs text-muted-foreground">Aktarılan ürün</dt>
                <dd className="baslik text-xl font-bold tabular-nums">1.248</dd>
              </div>
              <div className="rounded-xl bg-[color:var(--porselen)] p-3">
                <dt className="text-xs text-muted-foreground">Kâr oranı</dt>
                <dd className="baslik text-xl font-bold tabular-nums">%25</dd>
              </div>
            </dl>
          </article>

          <article className="rounded-3xl bg-[color:var(--murekkep)] p-7 text-white lg:col-span-2 dark:bg-[#23275a]">
            <h3 className="baslik text-xl font-bold">Pazaryerleri</h3>
            <p className="mt-2 text-sm text-white/75">Ürünleri bir kez gir, her kanala gönder. Stok satış oldukça her yerde düşer.</p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {PAZARYERLERI.map((p) => (
                <li key={p} className="rounded-full bg-white/10 px-3 py-1 text-sm">
                  {p}
                </li>
              ))}
            </ul>
          </article>

          <article className="grid gap-5 lg:col-span-2">
            <div className="rounded-3xl border border-[color:var(--border)] p-6">
              <Receipt className="h-5 w-5 text-[color:var(--turkuaz)] dark:text-[color:var(--turkuaz-acik)]" />
              <h3 className="baslik mt-2 text-lg font-bold">Fatura, cari, kasa</h3>
              <p className="mt-1 text-sm text-muted-foreground">e-Fatura, e-Arşiv, tahsilat ve banka hareketleri. Mali müşavirin kendi hesabıyla bakar.</p>
            </div>
            <div className="rounded-3xl border border-[color:var(--border)] p-6">
              <Wrench className="h-5 w-5 text-[color:var(--turkuaz)] dark:text-[color:var(--turkuaz-acik)]" />
              <h3 className="baslik mt-2 text-lg font-bold">AVM ve tesis arıza takibi</h3>
              <p className="mt-1 text-sm text-muted-foreground">Arıza kaydı, teknisyen ataması, periyodik bakım ve kiracıya faturalama.</p>
            </div>
          </article>
        </div>
        <p className="mt-8 text-muted-foreground">
          Kurulumda yalnızca kullanacağın bölümleri seçersin; menüde gerisi görünmez.
        </p>
      </section>

      {/* Fiyatlar */}
      {liste.length > 0 && (
        <section id="fiyatlar" className="scroll-mt-16 border-t border-[color:var(--border)] bg-[color:var(--porselen)] py-20">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="baslik text-3xl font-bold sm:text-4xl">Paketler</h2>
            <p className="mt-2 text-muted-foreground">Yıllık ödemede iki ay bizden. Fiyatlara KDV dahil değildir.</p>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {liste.map((p) => {
                const one = p.kod === "pro";
                return (
                  <div
                    key={p.id}
                    className={
                      one
                        ? "relative rounded-3xl bg-[color:var(--murekkep)] p-7 text-white shadow-xl dark:bg-[#23275a] md:-my-3 md:py-10"
                        : "rounded-3xl border border-[color:var(--border)] bg-card p-7"
                    }
                  >
                    {one && <span className="absolute right-6 top-6 rounded-full bg-[color:var(--safran)] px-3 py-1 text-xs font-semibold text-[#1c1f4a]">En çok seçilen</span>}
                    <h3 className="baslik text-xl font-bold">{p.ad}</h3>
                    <p className={one ? "mt-1 text-sm text-white/70" : "mt-1 text-sm text-muted-foreground"}>{p.aciklama}</p>
                    <p className="baslik mt-6 text-4xl font-extrabold tabular-nums">
                      {tl(p.aylikFiyatKurus)}
                      <span className={one ? "text-base font-normal text-white/70" : "text-base font-normal text-muted-foreground"}> / ay</span>
                    </p>
                    <ul className="mt-6 space-y-2.5 text-sm">
                      {p.ozellikler.map((o) => (
                        <li key={o} className="flex gap-2">
                          <Check className={one ? "mt-0.5 h-4 w-4 shrink-0 text-[color:var(--safran)]" : "mt-0.5 h-4 w-4 shrink-0 text-[color:var(--turkuaz)] dark:text-[color:var(--turkuaz-acik)]"} />
                          {o}
                        </li>
                      ))}
                    </ul>
                    <Link
                      href={`/kayit?paket=${p.kod}`}
                      className={
                        one
                          ? "mt-8 block rounded-full bg-[color:var(--safran)] py-3 text-center font-semibold text-[#1c1f4a] hover:brightness-105"
                          : "mt-8 block rounded-full border-2 border-[color:var(--murekkep)] py-2.5 text-center font-semibold hover:bg-accent dark:border-[color:var(--border)]"
                      }
                    >
                      {p.ad} ile başla
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Son çağrı */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <div className="cini relative overflow-hidden rounded-[2rem] px-8 py-14 text-white sm:px-14">
          <div className="relative max-w-xl">
            <h2 className="baslik text-3xl font-bold sm:text-5xl">İlk siparişin bu hafta gelsin.</h2>
            <p className="mt-4 text-white/80">Hesabını aç, ürünlerini Excel&apos;den yükle, alan adını seç. Kurulumu takılırsan ekibimiz seninle birlikte yapar.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/kayit" className="rounded-full bg-[color:var(--safran)] px-7 py-3 font-semibold text-[#1c1f4a] hover:brightness-105">
                Mağazanı kur
              </Link>
              <a href="mailto:info@swipeverse.net" className="rounded-full px-7 py-3 font-semibold ring-1 ring-white/40 hover:bg-white/10">
                Kurulum desteği iste
              </a>
            </div>
          </div>
          <Vazo acik className="absolute -bottom-6 right-6 hidden h-56 w-56 md:block lg:right-20" />
        </div>
      </section>
    </>
  );
}
