import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { env } from "@/lib/env";

import type { Tasarim } from "./tasarim";

export type Magaza = {
  tasarim?: Tasarim;
  ad: string;
  aciklama: string;
  renk: string;
  yayinda: boolean;
};
export type Urun = {
  id: string;
  ad: string;
  aciklama: string | null;
  resim: string | null;
  fiyat: number;
  oran: number;
  stok: number;
  miktar: number;
  ref: string | null;
  kaynak: string | null;
  yayinda: boolean;
  birim: string;
  koleksiyon: string;
};

export async function magazaBilgisi(tx: Tx, kilitle = false) {
  const [m] =
    await tx.execute<Magaza>(sql`select ad,aciklama,renk,yayinda,tasarim from erp.magazalar
    where firma_id=erp.aktif_firma_id() ${kilitle ? sql`for share` : sql``}`);
  return m;
}

export async function satisaAcik(tx: Tx) {
  if (!env().BILLING_ENABLED) return true;
  const [r] =
    await tx.execute(sql`select 1 from erp.abonelikler a join erp.paketler p on p.id=a.paket_id left join erp.firma_ayarlari fa on fa.firma_id=a.firma_id
    where a.firma_id=erp.aktif_firma_id() and 'satis'=any(p.moduller) and (fa.moduller is null or 'satis'=any(fa.moduller))
    and (a.durum='aktif' or (a.durum='deneme' and a.deneme_bitis>now()) or (a.durum='gecikmede' and a.ek_sure_bitis>now()))`);
  return !!r;
}

export async function katalog(
  tx: Tx,
  sadeceYayinda: boolean,
  idler?: string[],
) {
  return tx.execute<Urun>(sql`select coalesce(kat.ad,'Diğer') as koleksiyon,u.id,u.ad,u.aciklama,u.gorsel_url as resim, k.oran,b.kisaltma as birim,
    case when u.kdv_dahil then u.satis_fiyati_kurus else round(u.satis_fiyati_kurus*(1+k.oran/100.0))::integer end as fiyat,
    coalesce(m.yayinda,false) as yayinda,coalesce(m.miktar,0) as miktar,m.tedarik_ref as ref,m.kaynak,
    case when m.tedarik_ref is not null then m.tedarik_stok when m.kaynak is not null then least(m.kaynak_kalan,m.miktar) else least(coalesce(m.miktar,0),
      greatest(0,floor((select coalesce(sum(h.miktar),0) from erp.stok_hareketleri h where h.urun_id=u.id)))) end::integer as stok
    from erp.urunler u join erp.kdv_oranlari k on k.id=u.kdv_orani_id join erp.birimler b on b.id=u.birim_id
    left join erp.kategoriler kat on kat.id=u.kategori_id and kat.firma_id=u.firma_id
    left join erp.magaza_urunleri m on m.urun_id=u.id and m.firma_id=u.firma_id
    where u.aktif and u.deleted_at is null and u.firma_id=erp.aktif_firma_id()
    ${sadeceYayinda ? sql`and m.yayinda and u.satis_fiyati_kurus>0` : sql``}
    ${
      idler
        ? sql`and u.id in (${sql.join(
            idler.map((id) => sql`${id}::uuid`),
            sql`,`,
          )})`
        : sql``
    } order by u.ad,u.id`);
}
