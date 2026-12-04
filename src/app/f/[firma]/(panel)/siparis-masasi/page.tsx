import { sql } from "drizzle-orm";
import Link from "next/link";
import {
  kiraciGetir,
  kiraciOku,
  izinVar,
  sayfaIzni,
} from "@/modules/kiraci/baglam";
import { SayfaBasligi } from "@/components/ui";
import { Masa } from "./masa";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{
    gun?: string;
    ara?: string;
    kanal?: string;
    durum?: string;
    sayfa?: string;
  }>;
}) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "satis");
  const q = await searchParams,
    ara = String(q.ara ?? "")
      .trim()
      .slice(0, 150),
    kanal = String(q.kanal ?? "").slice(0, 80),
    durum = String(q.durum ?? "").slice(0, 80);
  const gun = q.gun === "bugun" ? "bugun" : "";
  const sayfa = Math.max(1, Math.min(100000, Math.floor(Number(q.sayfa) || 1)));
  const rows = await kiraciOku(k, (tx) =>
    tx.execute<{
      id: string;
      no: string;
      erp: string;
      kanal: string;
      durum: string;
      musteri: string;
      takip: string | null;
      toplam: number;
      kaynak: string;
      esid: string | null;
      gun: string | null;
    }>(sql`
 with orders as (
 select es.belge_id id,coalesce(es.uzak_no,es.uzak_id) no,m.platform kanal,es.hazirlik durum,es.musteri,es.takip_no takip,es.kesinti_kaynagi kaynak,es.id esid,es.planlanan_kargo_gunu gun
 from erp.eticaret_siparisleri es join erp.eticaret_magazalari m on m.id=es.magaza_id
 union all select s.belge_id,null,'vitrin',null,s.ad,cj.takip,'vitrin',null,null from erp.magaza_siparisleri s left join erp.cj_gonderileri cj on cj.belge_id=s.belge_id)
 select b.id,coalesce(o.no,b.belge_no) no,b.belge_no erp,o.kanal,coalesce(o.durum,b.durum::text) durum,o.musteri,o.takip,b.genel_toplam_kurus toplam,o.kaynak,o.esid,o.gun::text
 from orders o join erp.belgeler b on b.id=o.id where (${gun}='' or (o.gun=(now() at time zone 'Europe/Istanbul')::date and o.durum<>'kargolandi' and b.durum<>'iptal')) and (${kanal}='' or o.kanal=${kanal}) and (${durum}='' or coalesce(o.durum,b.durum::text)=${durum}) and
 (${ara}='' or concat_ws(' ',o.no,b.belge_no,o.musteri,o.takip) ilike ${"%" + ara + "%"} or exists (select 1 from erp.belge_satirlari bs join erp.urunler u on u.id=bs.urun_id where bs.belge_id=b.id and (u.barkod=${ara} or u.stok_kodu=${ara})) or exists(select 1 from erp.magaza_kalemleri mk join erp.urunler u on u.id=mk.urun_id where mk.belge_id=b.id and (u.barkod=${ara} or u.stok_kodu=${ara})))
 order by b.created_at desc,b.id limit 51 offset ${(sayfa - 1) * 50}`),
  );
  const url = (n: number) =>
    "?" + new URLSearchParams({ ara, kanal, durum, gun, sayfa: String(n) });
  return (
    <>
      <SayfaBasligi
        baslik="Sipariş masası"
        aciklama="Vitrin ve pazaryeri siparişlerini aynı listede bulun."
      />
      <Masa
        key={JSON.stringify([ara, kanal, durum, gun])}
        filtre={{ ara, kanal, durum, gun }}
        yaz={izinVar(k, "satis", "duzenle") && !k.saltOkunur}
        rows={[...rows].slice(0, 50)}
        taban={k.taban}
        kimlik={k.firma.id + ":" + k.kullanici.id}
      />
      <nav className="mt-5 flex gap-5">
        {sayfa > 1 && <Link href={url(sayfa - 1)}>← Önceki sayfa</Link>}
        {rows.length > 50 && <Link href={url(sayfa + 1)}>Sonraki sayfa →</Link>}
      </nav>
    </>
  );
}
