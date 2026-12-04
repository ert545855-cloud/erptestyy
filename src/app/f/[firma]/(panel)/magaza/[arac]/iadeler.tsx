import { KayitFormu } from "./kayit-formu";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { tl } from "@/lib/para";
import { iadeIsle } from "./actions";
export async function Iadeler({ tx, yaz }: { tx: Tx; yaz: boolean }) {
  const rows = await tx.execute<{
    belge_id: string;
    urun_id: string;
    ad: string;
    no: string;
    durum: string;
    tur: string;
    neden: string;
    miktar: number;
    stok_iade: boolean;
    geri_kurus: number;
  }>(sql`
    select i.*,u.ad,b.belge_no no from erp.magaza_iadeleri i join erp.urunler u on u.id=i.urun_id join erp.belgeler b on b.id=i.belge_id order by i.created_at desc limit 200`);
  return (
    <>
      <p>
        Ürünü kontrol ettikten sonra sonucu kaydedin. Geri ödeme tutarı, ödeme
        sağlayıcınızda veya bankanızda tamamladığınız işlemi belgeler.
      </p>
      {!rows.length && <p>Henüz iade veya değişim talebi yok.</p>}
      {rows.map((r) => (
        <article className="isletme-kart" key={r.belge_id + r.urun_id}>
          <h2>
            {r.no} · {r.ad}
          </h2>
          <p>
            {r.tur === "iade" ? "İade" : "Değişim"} · {r.miktar} adet ·{" "}
            {r.durum}
          </p>
          <p>{r.neden}</p>
          {!["talep", "Teslim alındı"].includes(r.durum) ? (
            <p>
              Geri ödeme {tl(r.geri_kurus)} ·{" "}
              {r.stok_iade ? "Vitrin stoğuna döndü" : "Stok eklenmedi"}
            </p>
          ) : (
            <KayitFormu islem={iadeIsle}>
              <fieldset disabled={!yaz}>
                <input type="hidden" name="belge" value={r.belge_id} />
                <input type="hidden" name="urun" value={r.urun_id} />
                {r.durum === "talep" ? (
                  <>
                    <button name="islem" value="al">
                      Teslim alındı
                    </button>
                    <button name="islem" value="ret">
                      Reddet
                    </button>
                  </>
                ) : (
                  <>
                    {r.tur === "iade" && (
                      <label>
                        Yapılan geri ödeme (₺)
                        <input
                          name="geri"
                          type="number"
                          min="0"
                          step=".01"
                          required
                        />
                      </label>
                    )}
                    <label>
                      <input type="checkbox" name="stok" /> Satılabilir ürünü
                      vitrin stoğuna geri al
                    </label>
                    <button name="islem" value="bitir">
                      {r.tur === "iade"
                        ? "Geri ödemeyi kaydet"
                        : "Değişim gönderildi"}
                    </button>
                  </>
                )}
              </fieldset>
            </KayitFormu>
          )}
        </article>
      ))}
    </>
  );
}
