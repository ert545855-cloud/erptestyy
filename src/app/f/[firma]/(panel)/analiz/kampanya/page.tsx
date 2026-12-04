import Link from "next/link";
import { sql } from "drizzle-orm";
import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { kesintiAyari } from "@/modules/eticaret/kanal";
import { SayfaBasligi, Girdi, Dugme } from "@/components/ui";
import { Simulator, type Urun } from "./simulator";

export const metadata = { title: "Kampanya ve fiyat analizi" };
export default async function Kampanya({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{ ara?: string }>;
}) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "raporlar");
  const ara = String((await searchParams).ara ?? "")
    .trim()
    .slice(0, 100);
  const { urunler, kanallar } = await kiraciOku(k, async (tx) => {
    const urunler = await tx.execute<Urun>(sql`
      select u.id,u.ad,u.stok_kodu kod,k.oran::float8 kdv,
        round(u.satis_fiyati_kurus * (case when u.kdv_dahil then 1 else 1+k.oran/100.0 end))::int8 fiyat,
        coalesce(m.kaynak_maliyet,nullif(round(u.alis_fiyati_kurus / (case when u.kdv_dahil then 1+k.oran/100.0 else 1 end)),0)) maliyet,
        coalesce(m.hedef,20) hedef
      from erp.urunler u join erp.kdv_oranlari k on k.id=u.kdv_orani_id
      left join erp.magaza_urunleri m on m.urun_id=u.id
      where u.aktif and u.deleted_at is null and (u.ad ilike ${"%" + ara + "%"} or u.stok_kodu ilike ${"%" + ara + "%"})
      order by u.ad,u.id limit 50`);
    const magazalar = await tx.execute<{
      id: string;
      ad: string;
      platform: string;
      ayarlar: Record<string, unknown>;
    }>(sql`
      select id,ad,platform,ayarlar from erp.eticaret_magazalari where aktif and deleted_at is null order by platform,ad`);
    return {
      urunler: [...urunler],
      kanallar: magazalar.map((m) => ({
        id: m.id,
        ad: m.ad + " · " + m.platform,
        ...kesintiAyari(m.ayarlar),
      })),
    };
  });
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <SayfaBasligi
        baslik="Kampanya ve fiyat analizi"
        aciklama="İndirime girmeden önce bir ürünün liste ve kampanya fiyatındaki kazancını karşılaştırın."
      />
      <Link
        className="text-sm text-primary underline"
        href={k.taban + "/analiz?s=kar"}
      >
        Gerçekleşen kanal ve ürün kârlarını gör →
      </Link>
      <form className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          Ürün adı veya stok kodu
          <Girdi name="ara" maxLength={100} defaultValue={ara} />
        </label>
        <Dugme type="submit">Ürün ara</Dugme>
      </form>
      <Simulator key={ara} urunler={urunler} kanallar={kanallar} />
    </div>
  );
}
