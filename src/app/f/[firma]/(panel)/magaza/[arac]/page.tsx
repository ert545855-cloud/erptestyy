import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import {
  kiraciGetir,
  kiraciOku,
  sayfaIzni,
  izinVar,
} from "@/modules/kiraci/baglam";
import { magazaBilgisi, katalog } from "@/modules/magaza/katalog";
import type { Esleme } from "@/modules/magaza/tedarik/katalog-dosyasi";
import { tl } from "@/lib/para";
import { Kar } from "./kar";
import { Editor } from "./editor";
import { Uyarilar } from "./uyarilar";
import { Iadeler } from "./iadeler";
import { Aktarim } from "./aktarim";
import "./isletme.css";

const adlar = new Map([
  ["kar", "Sipariş kârlılığı"],
  ["tasarim", "Vitrin tasarımı"],
  ["uyarilar", "Fiyat ve stok uyarıları"],
  ["iadeler", "İade ve değişim merkezi"],
  ["katalog", "Tedarikçi kataloğu"],
]);
export default async function Arac({
  params,
}: {
  params: Promise<{ firma: string; arac: string }>;
}) {
  const { firma, arac } = await params;
  const ad = adlar.get(arac);
  if (!ad) notFound();
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "satis");
  if (arac === "kar") sayfaIzni(k, "raporlar");
  if (arac === "tasarim" || arac === "katalog")
    sayfaIzni(k, "ayarlar", "duzenle");
  if (arac === "uyarilar") sayfaIzni(k, "stok");
  if (arac === "katalog") sayfaIzni(k, "stok", "duzenle");
  const yaz = !k.saltOkunur && izinVar(k, "satis", "duzenle");
  const icerik = await kiraciOku(k, async (tx) => {
    if (arac === "kar") return Kar({ tx, yaz });
    if (arac === "iadeler") return Iadeler({ tx, yaz });
    if (arac === "uyarilar")
      return Uyarilar({ tx, kimlik:k.firma.id+":"+k.kullanici.id, yaz: yaz && izinVar(k, "stok", "duzenle") });
    if (arac === "katalog") {
      const kaynaklar = await tx.execute<{ ad: string; esleme: Esleme }>(
        sql`select ad,esleme from erp.magaza_kaynaklari order by ad`,
      );
      const rows = await tx.execute<{ad:string;kod:string;kaynak:string;kalan:number;maliyet:number;tarih:string;gonderim:string|null}>(sql`
        select u.ad,u.stok_kodu kod,m.kaynak,m.kaynak_kalan kalan,m.kaynak_maliyet maliyet,m.kaynak_tarih tarih,k.esleme->>'gonderim' gonderim
        from erp.magaza_urunleri m join erp.urunler u on u.id=m.urun_id left join erp.magaza_kaynaklari k on k.ad=m.kaynak and k.firma_id=m.firma_id
        where m.kaynak is not null and u.deleted_at is null order by m.kaynak_tarih desc,u.ad limit 100`);
      return <><Aktarim kaynaklar={[...kaynaklar]} />{rows.length>0 && <section><h2>Son güncellenen 100 tedarikçi ürünü</h2>{rows.map(r=><article className="isletme-kart" key={r.kod}>
        <strong>{r.ad} · {r.kod}</strong><p>{r.kaynak} · Maliyet {tl(r.maliyet)} · Kalan stok {r.kalan}</p>
        <p>Stok güncellemesi {new Date(r.tarih).toLocaleString("tr-TR",{timeZone:"Europe/Istanbul"})} · Gönderim {r.gonderim || "belirtilmedi"}</p></article>)}</section>}</>;
    }
    const m = (await magazaBilgisi(tx)) ?? {
      ad: k.firma.ad,
      aciklama: "",
      renk: "#234acc",
      yayinda: false,
    };
    const urunler = (await katalog(tx, true)).map(
      ({ id, ad, aciklama, resim, fiyat, stok, ref, koleksiyon }) => ({
        id,
        ad,
        aciklama,
        resim,
        fiyat,
        stok,
        tedarik: !!ref,
        koleksiyon,
      }),
    );
    return <Editor m={m} slug={firma} urunler={urunler} />;
  });
  return (
    <div className="isletme mx-auto max-w-5xl space-y-4">
      <Link className="text-sm underline" href={k.taban + "/magaza"}>
        ← Mağazam
      </Link>
      <h1 className="text-3xl font-bold">{ad}</h1>
      {icerik}
    </div>
  );
}
