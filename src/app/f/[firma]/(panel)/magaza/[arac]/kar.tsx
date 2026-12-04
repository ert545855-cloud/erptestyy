import { KayitFormu } from "./kayit-formu";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { tl } from "@/lib/para";
import { giderKaydet } from "./actions";

export async function Kar({ tx, yaz }: { tx: Tx; yaz: boolean }) {
  const rows = await tx.execute<{
    id: string;
    no: string;
    net: number;
    maliyet: number;
    eksik: boolean;
    kargo: number | null;
    komisyon: number | null;
    iade: number;
  }>(sql`
    select b.id,b.belge_no no,b.ara_toplam_kurus net,s.kargo_kurus kargo,s.komisyon_kurus komisyon,
    coalesce(sum(l.maliyet_kurus*(l.miktar-case when i.stok_iade then i.miktar else 0 end)),0) maliyet,
    bool_or(l.maliyet_kurus is null or l.net_kurus is null) eksik,
    coalesce(sum(round(i.geri_kurus*l.net_kurus::numeric/nullif(l.brut_kurus,0))),0) iade
    from erp.magaza_siparisleri s join erp.belgeler b on b.id=s.belge_id
    join erp.magaza_kalemleri l on l.belge_id=b.id left join erp.magaza_iadeleri i on i.belge_id=l.belge_id and i.urun_id=l.urun_id
    where b.durum<>'iptal' group by b.id,s.belge_id order by s.created_at desc limit 150`);
  return (
    <>
      <p>
        KDV hariç satıştan ürün maliyeti, komisyon, kargo ve kaydedilen geri
        ödemeler düşülür. Gider oluşmadıysa 0 girin.
      </p>
      {rows.length === 0 && <p>Henüz sipariş yok.</p>}
      {rows.map((r) => (
        <article className="isletme-kart" key={r.id}>
          <h2>{r.no}</h2>
          <p>
            Net satış {tl(r.net)} · Ürün maliyeti {tl(r.maliyet)} · İade{" "}
            {tl(r.iade)}
          </p>
          <strong>
            {r.eksik || r.kargo === null || r.komisyon === null
              ? "Tahmini kâr"
              : "Sipariş kârı"}{" "}
            ·{" "}
            {tl(
              Number(r.net) -
                Number(r.maliyet) -
                Number(r.iade) -
                Number(r.kargo) -
                Number(r.komisyon),
            )}
          </strong>
          <small>Satış ERP belgesinden, ürün maliyeti sipariş kaydından alınır. Kargo ve komisyon mağazanın girdiği giderlerdir.</small>
          {r.eksik && <small>Eksik veya geçmiş maliyet kaydı var.</small>}
          <KayitFormu islem={giderKaydet}>
            <input type="hidden" name="id" value={r.id} />
            <fieldset disabled={!yaz}>
              <label>
                Kargo (₺)
                <input
                  name="kargo"
                  type="number"
                  step=".01"
                  min="0"
                  required
                  defaultValue={r.kargo === null ? "" : r.kargo / 100}
                />
              </label>
              <label>
                Komisyon (₺)
                <input
                  name="komisyon"
                  type="number"
                  min="0"
                  step=".01"
                  required
                  defaultValue={r.komisyon === null ? "" : r.komisyon / 100}
                />
              </label>
              <button>Giderleri kaydet</button>
            </fieldset>
          </KayitFormu>
        </article>
      ))}
    </>
  );
}
