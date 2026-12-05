import Link from "next/link";
import { adminOzet } from "@/modules/admin/servis";
import { env } from "@/lib/env";
import { Istatistik, Kart, KartAdi, KartBaslik, KartIcerik } from "@/components/ui";
import { OnayliIslem } from "@/components/istemci";
import { tl } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";
import { talepEylemi } from "./eylemler";

export const dynamic = "force-dynamic";

export default async function AdminOzet() {
  const o = await adminOzet();
  const t = env().TENANT_MODE === "subdomain" ? "" : "/admin";
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Özet</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Istatistik etiket="Aylık yinelenen gelir (MRR)" deger={tl(o.mrrKurus)} alt={`Yıllık: ${tl(o.mrrKurus * 12)}`} />
        <Istatistik etiket="Firmalar" deger={String(o.sayilar.toplam)} alt={`${o.sayilar.aktif} ödeyen · ${o.sayilar.deneme} deneme`} />
        <Istatistik etiket="Ödemesi geciken" deger={String(o.sayilar.gecikmede)} />
        <Istatistik etiket="Salt okunur / askıda" deger={`${o.sayilar.salt_okunur} / ${o.sayilar.askida}`} />
      </div>
      {o.donusum && <section className="mt-6 rounded-xl border p-5"><h2 className="font-bold">Ürünle deneme · Son 30 günde başlayanlar</h2>
        <p>{o.donusum.onizleme} önizleme · {o.donusum.kayit} mağaza kaydı (%{Math.round(100*o.donusum.kayit/Math.max(1,o.donusum.onizleme))}) · {o.donusum.paylasim} mağaza ilk linkini kopyaladı veya WhatsApp’ı açtı (kayıtların %{Math.round(100*o.donusum.paylasim/Math.max(1,o.donusum.kayit))})</p></section>}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Kart>
          <KartBaslik><KartAdi>Denemesi 7 gün içinde bitecek</KartAdi></KartBaslik>
          <KartIcerik>
            <ul className="divide-y text-sm">
              {o.denemeBitenler.map((f) => (
                <li key={f.id} className="flex justify-between py-2">
                  <Link href={`${t}/firmalar/${f.id}`} className="hover:underline">{f.ad} <span className="text-muted-foreground">({f.slug})</span></Link>
                  <span>{tarihYazi(f.bitis)}</span>
                </li>
              ))}
              {o.denemeBitenler.length === 0 && <li className="py-2 text-muted-foreground">Yok</li>}
            </ul>
          </KartIcerik>
        </Kart>
        <Kart>
          <KartBaslik><KartAdi>Bekleyen KVKK / kapatma talepleri</KartAdi></KartBaslik>
          <KartIcerik>
            <ul className="divide-y text-sm">
              {o.talepler.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-2 py-2">
                  <Link href={`${t}/firmalar/${x.firmaId}`} className="hover:underline">
                    {x.firma} — {x.tip === "hesap_kapatma" ? "Hesap kapatma" : "Veri talebi"} ({tarihYazi(x.tarih)})
                  </Link>
                  <OnayliIslem eylem={talepEylemi} gizliAlanlar={{ id: x.id, durum: "tamamlandi" }} onayMetni="Talep tamamlandı olarak işaretlensin mi?">
                    Tamamlandı
                  </OnayliIslem>
                </li>
              ))}
              {o.talepler.length === 0 && <li className="py-2 text-muted-foreground">Yok</li>}
            </ul>
          </KartIcerik>
        </Kart>
      </div>
    </>
  );
}
