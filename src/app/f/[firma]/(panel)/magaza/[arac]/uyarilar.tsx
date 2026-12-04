import { Toplu } from "./toplu";
import { KayitFormu } from "./kayit-formu";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { tl } from "@/lib/para";
import { fiyatKaydet } from "./actions";

export async function Uyarilar({ tx, yaz,kimlik }: { tx: Tx; yaz: boolean;kimlik:string }) {
  const rows = await tx.execute<{
    kaynak:string|null; tarih:string|null; id: string;
    ad: string;
    fiyat: number;
    maliyet: number | null;
    hedef: number;
    stok: number;
    eski: number | null;
    onceki: number | null;
    son: number | null;
    dahil: boolean;
    oran: number;
  }>(sql`
    select m.kaynak,to_char(m.kaynak_tarih at time zone 'Europe/Istanbul','DD.MM.YYYY HH24:MI') tarih,u.id,u.ad,u.satis_fiyati_kurus fiyat,u.kdv_dahil dahil,k.oran,m.hedef,
    coalesce(m.kaynak_maliyet,nullif(round(u.alis_fiyati_kurus/(case when u.kdv_dahil then 1+k.oran/100.0 else 1 end)),0)) maliyet,
    m.onceki_stok eski,m.onceki_maliyet onceki,m.kaynak_maliyet son,coalesce(m.kaynak_stok,m.tedarik_stok) stok
    from erp.magaza_urunleri m join erp.urunler u on u.id=m.urun_id join erp.kdv_oranlari k on k.id=u.kdv_orani_id
    where u.aktif and u.deleted_at is null and (m.kaynak is not null or m.tedarik_ref is not null) order by u.ad`);
  return (
    <>
      <p>
        Ürün marjı KDV hariç satış fiyatı ve alış maliyetiyle hesaplanır.
        Buradaki fiyat değişiklikleri ERP satış fiyatına da uygulanır.
      </p>
      {yaz&&rows.length>0&&<Toplu kimlik={kimlik} urunler={rows.map(({id,ad,fiyat,maliyet})=>({id,ad,fiyat,maliyet}))}/>}
      {!rows.length && (
        <p>
          Uyarı almak için bir tedarikçi kataloğu yükleyin veya CJ varyantı
          eşleştirin.
        </p>
      )}
      {rows.map((r) => {
        const net = Number(r.fiyat) / (r.dahil ? 1 + Number(r.oran) / 100 : 1);
        const marj =
          r.maliyet !== null && net > 0
            ? 100 * (1 - Number(r.maliyet) / net)
            : null;
        return (
          <article className="isletme-kart" key={r.id}>
            <h2>{r.ad}</h2><small>{r.kaynak??"CJ Dropshipping"} · {r.tarih ? "Son katalog güncellemesi "+r.tarih+" (TSİ)" : "Güncelleme zamanı kayıtlı değil"}</small>
            <strong>
              {marj === null
                ? "Maliyet veya fiyat eksik"
                : marj < r.hedef
                  ? "Hedef marjın altında"
                  : "Hedef marj karşılanıyor"}
            </strong>
            <p>
              {marj === null ? "" : "Marj %" + marj.toFixed(1) + " · "}Tedarikçi
              stoğu {r.stok}
              {r.eski !== null && r.eski !== r.stok
                ? " (önce " + r.eski + ")"
                : ""}
              {r.stok === 0 ? " · Tükendi" : ""}
            </p>
            <p>
              Alış maliyeti {r.maliyet === null ? "bilinmiyor" : tl(r.maliyet)}
              {r.onceki !== null && r.onceki !== r.son
                ? " · Önce " + tl(r.onceki)
                : ""}
            </p>
            <KayitFormu islem={fiyatKaydet}>
              <fieldset disabled={!yaz}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="onceki" value={r.fiyat} />
                <label>
                  ERP satış fiyatı (₺, KDV {r.dahil ? "dahil" : "hariç"})
                  <input
                    required
                    type="number"
                    min=".01"
                    step=".01"
                    name="fiyat"
                    defaultValue={r.fiyat / 100}
                  />
                </label>
                <label>
                  Hedef marj (%)
                  <input
                    required
                    type="number"
                    name="hedef"
                    min="0"
                    max="99"
                    defaultValue={r.hedef}
                  />
                </label>
                <button>Güncelle</button>
              </fieldset>
            </KayitFormu>
          </article>
        );
      })}
    </>
  );
}
