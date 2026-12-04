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
      return <Aktarim kaynaklar={[...kaynaklar]} />;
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
