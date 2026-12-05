import { SatisLinki } from "./satis-linki";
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
  const ayarlar = [
    { ikon: Store, ad: "Trendyol kataloğunu bağla", yol: "/eklentiler/kanal/trendyol", goster: izinVar(k,"eklentiler") },
    { ikon: CreditCard, ad: "Kampanya ve fiyat analizi", yol: "/analiz/kampanya", goster: izinVar(k,"raporlar") },
    { ikon: CreditCard, ad: "Sipariş kârlılığı", yol: "/magaza/kar", goster: izinVar(k,"raporlar") },
    { ikon: Store, ad: "Vitrin tasarımı", yol: "/magaza/tasarim", goster: izinVar(k,"ayarlar","duzenle") },
    { ikon: Truck, ad: "Fiyat ve stok uyarıları", yol: "/magaza/uyarilar", goster: izinVar(k,"stok") },
    { ikon: Truck, ad: "İade ve değişim merkezi", yol: "/magaza/iadeler", goster: true },
    { ikon: Globe, ad: "Tedarikçi kataloğu", yol: "/magaza/katalog", goster: izinVar(k,"stok","duzenle") && izinVar(k,"ayarlar","duzenle") },
    { ikon: Globe, ad: "Alan adı", yol: "/magaza/alan", goster: izinVar(k, "ayarlar", "duzenle") },
    { ikon: Truck, ad: "Dropshipping", yol: "/magaza/tedarik", goster: izinVar(k, "ayarlar", "duzenle") && izinVar(k, "satis", "duzenle") },
    { ikon: CreditCard, ad: "Ödeme ayarları", yol: "/eklentiler/baglanti/iyzico", goster: izinVar(k, "eklentiler") },
    { ikon: Mail, ad: "E-posta ayarları", yol: "/ayarlar/eposta", goster: izinVar(k, "ayarlar") },
  ].filter(a => a.goster);
  const odemeDurumu: Record<string, string> = { bekliyor: "Ödeme bekleniyor", odendi: "Ödendi", iptal: "İptal", suresi_doldu: "Süresi doldu" };
  const box = "rounded-2xl border bg-card p-5";
  const inp = "w-full rounded-lg border px-3 py-2 bg-background";
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-l-8 border-l-[#dffa20] bg-linear-to-br from-[#11152d] to-[#243c9c] p-7 text-white">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-[#dffa20]"><Store size={18} /> Mağaza yönetimi</div>
          <h1 className="mt-4 text-3xl font-bold">{m?.ad || "Mağazam"}</h1>
          <p className="mt-2 text-slate-300">
            {m?.yayinda ? "Mağaza yayında" : "Mağaza taslak halinde"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">{yaz&&<Link className="rounded-lg bg-[#dffa20] px-4 py-2 font-semibold text-slate-950" href={k.taban+"/magaza/tasarim"}>Web sitesini düzenle</Link>}{m?.yayinda && (
          <a
            href={env().APP_URL + "/vitrin/" + firma}
            className="rounded-lg bg-white px-4 py-2 text-slate-900"
          >
            Vitrini aç
          </a>
        )}</div>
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
      <nav aria-label="Mağaza bölümleri" className="flex flex-wrap gap-2 rounded-xl border bg-card p-2">
        {[["siparisler", "Son siparişler"], ["vitrin", "Vitrin ayarları"], ["katalog", "Ürün kataloğu"]].map(([id, ad]) =>
          <a key={id} href={`#${id}`} className="rounded-lg px-3 py-2 text-sm font-semibold hover:bg-accent">{ad}</a>
        )}
      </nav>
      {ayarlar.length > 0 && <nav aria-label="Mağaza bağlantıları" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {ayarlar.map(({ ikon: Icon, ad, yol }) =>
          <Link key={yol} className="flex items-center gap-3 rounded-xl border bg-card p-4 font-semibold hover:border-primary" href={k.taban + yol}>
            <Icon size={20} className="text-primary" />{ad}
          </Link>
        )}
      </nav>}
      <section id="siparisler" className={box + " scroll-mt-24"}>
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
              {s.yontem === "kart" ? "Kart · " + (odemeDurumu[s.durum ?? ""] ?? "Durum bilinmiyor") : "Kapıda ödeme"}
            </span>
            <strong>{tl(s.toplam)}</strong>
          </Link>
        ))}
      </section>
      <section id="vitrin" className={box + " scroll-mt-24"}>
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
      <section id="katalog" className={box + " scroll-mt-24"}>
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
          <div key={u.id} className="border-t py-3">
          {m?.yayinda && u.yayinda && u.fiyat>0 && <SatisLinki url={new URL("/vitrin/"+firma+"#urun-"+u.id,env().APP_URL).href} ad={u.ad}/>}
          <form action={urunKaydet}>
            <fieldset
              disabled={!yaz}
              className="flex flex-wrap items-center gap-3"
            >
              <div className="min-w-40 flex-1">
                <b>{u.ad}</b>
                <small className="block">
                  {tl(u.fiyat)} · {u.kaynak ?? (u.ref ? "CJdropshipping" : "Depo")}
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
          </form></div>
        ))}
      </section>
    </div>
  );
}
