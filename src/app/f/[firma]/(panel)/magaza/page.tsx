import Link from "next/link";
import { sql } from "drizzle-orm";
import { Globe, Truck, Mail, CreditCard, Store } from "lucide-react";
import {
  kiraciGetir,
  kiraciOku,
  izinVar,
  sayfaIzni,
} from "@/modules/kiraci/baglam";
import { katalog, magazaBilgisi } from "@/modules/magaza/katalog";
import { env } from "@/lib/env";
import { tl } from "@/lib/para";
import { magazaKaydet, urunKaydet } from "./eylemler";

export default async function Panel({
  params,
}: {
  params: Promise<{ firma: string }>;
}) {
  const { firma } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "satis");
  const yaz = izinVar(k, "ayarlar", "duzenle") && !k.saltOkunur;
  const { m, urunler, siparisler, ozet } = await kiraciOku(k, async (tx) => ({
    m: await magazaBilgisi(tx),
    urunler: await katalog(tx, false),
    ozet: (
      await tx.execute<{
        adet: number;
        toplam: number;
      }>(sql`select count(*)::int as adet,coalesce(sum(b.genel_toplam_kurus),0) as toplam
      from erp.magaza_siparisleri s join erp.belgeler b on b.id=s.belge_id where s.created_at>=now()-interval '7 days' and b.durum<>'iptal'`)
    )[0],
    siparisler: await tx.execute<{
      id: string;
      no: string;
      ad: string;
      toplam: number;
      yontem: string;
      durum: string | null;
    }>(sql`select b.id,b.belge_no as no,s.ad,b.genel_toplam_kurus as toplam,s.odeme_yontemi as yontem,o.durum from erp.magaza_siparisleri s
    join erp.belgeler b on b.id=s.belge_id left join erp.odeme_linkleri o on o.id=s.odeme_linki_id order by s.created_at desc limit 50`),
  }));
  const box = "rounded-2xl border bg-card p-5";
  const inp = "w-full rounded-lg border px-3 py-2 bg-background";
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-slate-950 p-7 text-white">
        <div>
          <Store />
          <h1 className="mt-4 text-3xl font-bold">{m?.ad || "Mağazam"}</h1>
          <p className="mt-2 text-slate-300">
            {m?.yayinda ? "Mağaza yayında" : "Mağaza taslak halinde"}
          </p>
        </div>
        {m?.yayinda && (
          <a
            href={env().APP_URL + "/vitrin/" + firma}
            className="rounded-lg bg-white px-4 py-2 text-slate-900"
          >
            Vitrini aç
          </a>
        )}
      </header>
      <section aria-label="Mağaza özeti" className="grid gap-3 sm:grid-cols-3">
        {[
          ["Son 7 gün · Sipariş tutarı", tl(ozet?.toplam)],
          ["Son 7 gün · Sipariş", ozet?.adet ?? 0],
          [
            "Vitrindeki ürünler",
            urunler.filter((u) => u.yayinda && u.fiyat > 0).length,
          ],
        ].map(([ad, deger]) => (
          <div key={ad} className={box}>
            <span className="text-sm text-muted-foreground">{ad}</span>
            <strong className="mt-2 block text-2xl">{deger}</strong>
          </div>
        ))}
      </section>
      <nav className="grid gap-3 sm:grid-cols-4">
        {[
          [Globe, "Alan adı", "/magaza/alan"],
          [Truck, "Dropshipping", "/magaza/tedarik"],
          [CreditCard, "Ödeme ayarları", "/eklentiler/baglanti/iyzico"],
          [Mail, "E-posta ayarları", "/ayarlar/eposta"],
        ].map(([icon, ad, url]) => {
          const Icon = icon as typeof Globe;
          return (
            <Link
              key={String(url)}
              className={box + " flex items-center gap-3 font-semibold"}
              href={k.taban + url}
            >
              <Icon size={20} />
              {String(ad)}
            </Link>
          );
        })}
      </nav>
      <section className={box}>
        <h2 className="mb-3 text-xl font-semibold">Son siparişler</h2>
        {!siparisler.length && <p>Henüz mağaza siparişi yok.</p>}
        {siparisler.map((s) => (
          <Link
            key={s.id}
            href={k.taban + "/belgeler/" + s.id}
            className="flex flex-wrap justify-between gap-3 border-t py-3"
          >
            <b>{s.no}</b>
            <span>{s.ad}</span>
            <span>
              {s.yontem === "kart" ? "Kart · " + s.durum : "Kapıda ödeme"}
            </span>
            <strong>{tl(s.toplam)}</strong>
          </Link>
        ))}
      </section>
      <section className={box}>
        <h2 className="mb-4 text-xl font-semibold">Vitrin ayarları</h2>
        <form action={magazaKaydet}>
          <fieldset disabled={!yaz} className="grid gap-4 md:grid-cols-2">
            <label>
              Mağaza adı
              <input
                name="ad"
                required
                minLength={2}
                maxLength={100}
                defaultValue={m?.ad ?? k.firma.ad}
                className={inp}
              />
            </label>
            <label>
              Tema rengi
              <input
                name="renk"
                type="color"
                defaultValue={m?.renk ?? "#2454d5"}
                className="block h-10 w-20"
              />
            </label>
            <label className="md:col-span-2">
              Vitrin açıklaması
              <textarea
                name="aciklama"
                maxLength={600}
                defaultValue={m?.aciklama}
                className={inp}
              />
            </label>
            <label>
              <input
                type="checkbox"
                name="yayinda"
                defaultChecked={m?.yayinda}
              />{" "}
              Mağazayı yayınla
            </label>
            <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">
              Ayarları kaydet
            </button>
          </fieldset>
        </form>
      </section>
      <section className={box}>
        <h2 className="text-xl font-semibold">Satışa açılan ürünler</h2>
        <p className="my-2 text-sm text-muted-foreground">
          Her ürün için mağazaya ayırdığınız adedi girin. Tedarikçiye bağlı
          ürünlerde tedarikçi stoğu kullanılır.
        </p>
        {!urunler.length && (
          <Link className="underline" href={k.taban + "/urunler"}>
            ERP kataloğuna ürün ekle
          </Link>
        )}
        {urunler.map((u) => (
          <form action={urunKaydet} key={u.id} className="border-t py-3">
            <fieldset
              disabled={!yaz}
              className="flex flex-wrap items-center gap-3"
            >
              <div className="min-w-40 flex-1">
                <b>{u.ad}</b>
                <small className="block">
                  {tl(u.fiyat)} · {u.ref ? "Tedarikçi" : "Depo"}
                </small>
              </div>
              <input name="id" type="hidden" value={u.id} />
              <input name="onceki" type="hidden" value={u.miktar} />
              <label className="text-sm">
                Adet{" "}
                <input
                  name="miktar"
                  type="number"
                  min="0"
                  max="1000000"
                  required
                  defaultValue={u.miktar}
                  className="w-20 rounded-md border p-2"
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  name="yayinda"
                  defaultChecked={u.yayinda}
                />{" "}
                Yayında
              </label>
              <button className="rounded-lg border px-3 py-2">Kaydet</button>
            </fieldset>
          </form>
        ))}
      </section>
    </div>
  );
}
