"use client";
import { useState } from "react";
import { Package, ShoppingBag, Search, Minus, Plus } from "lucide-react";
import { tl } from "@/lib/para";
import type { Magaza, Urun } from "@/modules/magaza/katalog";
import { siparisVer } from "./siparis";

type Kart = Pick<
  Urun,
  "id" | "ad" | "aciklama" | "resim" | "fiyat" | "stok"
> & { tedarik: boolean; koleksiyon?: string };
export function Vitrin({
  slug,
  m,
  urunler,
  kart,
  ornekGorseller,
}: {
  slug: string;
  m: Magaza;
  urunler: Kart[];
  kart: boolean;
  ornekGorseller?: Record<string, React.ReactNode>;
}) {
  const [sepet, setSepet] = useState<Record<string, number>>({});
  const [kategori,setKategori]=useState("");
  const sirali = m.tasarim?.koleksiyonlar ?? [];
  const sira = (ad:string) => sirali.includes(ad) ? sirali.indexOf(ad) : sirali.length;
  const liste = [...urunler].sort((a,b)=>sira(a.koleksiyon ?? "")-sira(b.koleksiyon ?? ""));
  const kategoriler = [...new Set(liste.flatMap(u=>u.koleksiyon ? [u.koleksiyon] : []))];
  const [ara, setAra] = useState("");
  const [mesaj, setMesaj] = useState("");
  const [sonuc, setSonuc] = useState<{ no: string; url: string | null; anahtar: string } | null>(
    null,
  );
  const [bekle, setBekle] = useState(false);
  const [anahtar, setAnahtar] = useState("");
  const secili = urunler.filter((u) => sepet[u.id]);
  const kartGerekli = secili.some((u) => u.tedarik);
  const toplam = secili.reduce((s, u) => s + u.fiyat * sepet[u.id]!, 0);
  function adet(u: Kart, delta: number) {
    setAnahtar("");
    setSonuc(null);
    setMesaj("");
    setSepet((s) => ({
      ...s,
      [u.id]: Math.max(0, Math.min(99, u.stok, (s[u.id] ?? 0) + delta)),
    }));
  }
  async function tamamla(fd: FormData) {
    if (bekle || ornekGorseller) return;
    setBekle(true);
    setMesaj("");
    const key = anahtar || crypto.randomUUID();
    setAnahtar(key);
    try {
      const r = await siparisVer(slug, {
        ...Object.fromEntries(fd),
        anahtar: key,
        sepet: secili.map((u) => ({
          id: u.id,
          miktar: sepet[u.id],
          fiyat: u.fiyat,
        })),
      });
      if (r.ok) {
        setSonuc({...r,anahtar:key});
        setSepet({});
        setAnahtar("");
      } else setMesaj(r.mesaj);
    } catch {
      setMesaj("Bağlantı kesildi. Aynı siparişi tekrar deneyebilirsiniz.");
    } finally {
      setBekle(false);
    }
  }
  const alan = "w-full rounded-xl border bg-background px-3 py-2.5";
  return (
    <main className="mx-auto min-h-screen max-w-7xl px-5 pb-24 sm:px-10">
      <header className="flex items-center justify-between border-b py-5">
        <strong className="flex items-center gap-3">
          {m.tasarim?.logo ? <img src={m.tasarim.logo} alt="" className="h-10 max-w-32 object-contain" /> : <ShoppingBag style={{ color: m.renk }} />}
          {m.ad}
        </strong>
        <a href="#sepet" className="rounded-full border px-4 py-2">
          Sepet ({secili.reduce((n, u) => n + sepet[u.id]!, 0)})
        </a>
      </header>
      <section
        className="my-8 rounded-3xl px-7 py-12 text-white sm:px-12"
        style={{ background: m.tasarim?.kapak ? `linear-gradient(90deg,#101726dc,#10172666),url("${m.tasarim.kapak}") center / cover` : ornekGorseller && !slug
          ? 'linear-gradient(90deg, #141820 8%, #141820e0 36%, #12182188 68%, #10152544), url("/ticaret/katalog.webp") center 49% / cover'
          : `linear-gradient(120deg,#101726,${m.renk})` }}
      >
        <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
          {m.ad}
        </h1>
        <p className="mt-4 max-w-2xl whitespace-pre-line text-lg">
          {m.aciklama}
        </p>
      </section>
      <div className="grid gap-8 lg:grid-cols-[1fr_345px]">
        <section>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold">Ürünler</h2>
            <label className="flex items-center gap-2 rounded-xl border px-3 py-2">
              <Search size={18} />
              <input
                aria-label="Ürün ara"
                placeholder="Ürün ara"
                value={ara}
                onChange={(e) => setAra(e.target.value)}
              />
            </label>
          </div>
          {kategoriler.length>0 && <nav aria-label="Koleksiyonlar" className="mb-4 flex flex-wrap gap-2">{["",...kategoriler].map(ad=><button key={ad} aria-pressed={ad===kategori} className="rounded-lg border px-3 py-1 aria-pressed:bg-foreground aria-pressed:text-background" onClick={()=>setKategori(ad)}>{ad||"Tümü"}</button>)}</nav>}
          <div className="grid gap-4 sm:grid-cols-2">
            {liste.filter(u=>!kategori || u.koleksiyon===kategori)
              .filter((u) =>
                u.ad
                  .toLocaleLowerCase("tr")
                  .includes(ara.toLocaleLowerCase("tr")),
              )
              .map((u) => (
                <article
                  id={"urun-"+u.id}
                  key={u.id}
                  className="overflow-hidden rounded-2xl border bg-card"
                >
                  <div className="grid aspect-[4/3] place-items-center overflow-hidden bg-muted">
                    {ornekGorseller?.[u.id] ?? (u.resim ? (
                      <img
                        alt={u.ad}
                        src={u.resim}
                        className="size-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <Package size={42} className="text-muted-foreground" />
                    ))}
                  </div>
                  <div className="space-y-3 p-5">
                    <h3 className="text-xl font-semibold">{u.ad}</h3>
                    {u.aciklama && (
                      <p className="text-sm text-muted-foreground">
                        {u.aciklama}
                      </p>
                    )}
                    <strong>{tl(u.fiyat)}</strong>
                    <button
                      disabled={
                        bekle ||
                        u.stok < 1 ||
                        (sepet[u.id] ?? 0) >= Math.min(99, u.stok)
                      }
                      onClick={() => adet(u, 1)}
                      style={{ background: m.renk }}
                      className="block w-full rounded-xl p-3 font-semibold text-white disabled:opacity-50"
                    >
                      {u.stok ? "Sepete ekle" : "Tükendi"}
                    </button>
                  </div>
                </article>
              ))}
          </div>
          {!urunler.length && <p>Mağazada henüz ürün yayınlanmadı.</p>}
        </section>
        <aside
          id="sepet"
          className="h-fit scroll-mt-3 space-y-4 rounded-2xl border bg-card p-5"
        >
          <h2 className="text-2xl font-bold">Sepetim</h2>
          {sonuc && (
            <div role="status" className="space-y-3 rounded-xl bg-muted p-4">
              <b>Siparişiniz alındı</b>
              <p>{sonuc.no}</p><a className="block underline" href={`/vitrin/${slug}/siparisim/${sonuc.anahtar}`}>Siparişimi görüntüle · İade veya değişim</a>
              {sonuc.url && (
                <a className="underline" href={sonuc.url}>
                  Kartla ödemeye geç
                </a>
              )}
            </div>
          )}
          {!secili.length && !sonuc && (
            <p className="text-muted-foreground">Sepetiniz boş.</p>
          )}
          {secili.map((u) => (
            <div
              key={u.id}
              className="flex items-center justify-between border-b pb-3"
            >
              <span>
                {u.ad}
                <small className="block">{tl(u.fiyat)}</small>
              </span>
              <span className="flex items-center gap-2">
                <button
                  disabled={bekle}
                  onClick={() => adet(u, -1)}
                  aria-label={u.ad + " azalt"}
                >
                  <Minus size={18} />
                </button>
                {sepet[u.id]}
                <button
                  disabled={bekle}
                  onClick={() => adet(u, 1)}
                  aria-label={u.ad + " artır"}
                >
                  <Plus size={18} />
                </button>
              </span>
            </div>
          ))}
          {ornekGorseller && <div className="space-y-3">
            {secili.length > 0 && <strong className="flex justify-between">Toplam <span>{tl(toplam)}</span></strong>}
            <p className="text-sm text-muted-foreground">Bu örnek vitrinde sepeti deneyebilirsiniz. Gerçek sipariş ve ödeme alınmaz.</p>
            {!slug && <a href="/kayit" className="block rounded-xl bg-teal-800 p-3 text-center font-semibold text-white">Kendi mağazamı aç</a>}
          </div>}
          {secili.length > 0 && !ornekGorseller && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void tamamla(new FormData(e.currentTarget));
              }}
              className="space-y-4"
            >
              <strong className="flex justify-between">
                Toplam <span>{tl(toplam)}</span>
              </strong>
              <fieldset disabled={bekle} className="space-y-3">
                <legend className="mb-3 font-semibold">
                  Teslimat · Türkiye
                </legend>
                {(
                  [
                    ["ad", "Ad soyad", "text"],
                    ["email", "E-posta", "email"],
                    ["telefon", "Telefon", "tel"],
                    ["il", "İl", "text"],
                    ["ilce", "İlçe", "text"],
                    ["posta_kodu", "Posta kodu", "text"],
                  ] as const
                ).map(([n, l, t]) => (
                  <label key={n} className="block text-sm">
                    {l}
                    <input
                      name={n}
                      required
                      type={t}
                      pattern={n === "posta_kodu" ? "[0-9]{5}" : undefined}
                      className={alan}
                    />
                  </label>
                ))}
                <label className="block text-sm">
                  Açık adres
                  <textarea
                    name="adres"
                    minLength={8}
                    maxLength={500}
                    required
                    className={alan}
                  />
                </label>
                <label className="block text-sm">
                  Ödeme yöntemi
                  <select name="yontem" className={alan}>
                    {!kartGerekli && (
                      <option value="kapida">Kapıda ödeme</option>
                    )}
                    {kart && <option value="kart">Banka / kredi kartı</option>}
                  </select>
                </label>
              </fieldset>
              {mesaj && <p role="alert">{mesaj}</p>}
              {kartGerekli && !kart && (
                <p role="status">
                  Tedarikçi ürünleri için mağazanın kartla ödemeyi açması
                  gerekir.
                </p>
              )}
              <button
                disabled={bekle || (kartGerekli && !kart)}
                style={{ background: m.renk }}
                className="w-full rounded-xl p-3 font-semibold text-white"
              >
                {bekle ? "Kaydediliyor…" : "Siparişi tamamla"}
              </button>
            </form>
          )}
        </aside>
      </div>
    </main>
  );
}
