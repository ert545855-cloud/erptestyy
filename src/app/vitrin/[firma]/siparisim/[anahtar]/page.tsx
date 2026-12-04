import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { firmaBul } from "@/modules/kiraci/baglam";
import { kiraciIslemi } from "@/db";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Siparişim",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default async function Siparisim({
  params,
}: {
  params: Promise<{ firma: string; anahtar: string }>;
}) {
  const { firma, anahtar } = await params;
  if (!z.uuid().safeParse(anahtar).success) notFound();
  const f = await firmaBul(firma);
  if (!f || f.durum !== "aktif") notFound();
  const baglam = { firmaId: f.id, kullaniciId: null };
  const rows = await kiraciIslemi(baglam, (tx) =>
    tx.execute<{
      id: string;
      ad: string;
      no: string;
      adet: number;
      durum: string | null;
      iptal: boolean;
    }>(sql`
    select l.urun_id id,u.ad,b.belge_no no,l.miktar adet,i.durum,b.durum='iptal' iptal from erp.magaza_siparisleri s
    join erp.belgeler b on b.id=s.belge_id join erp.magaza_kalemleri l on l.belge_id=s.belge_id join erp.urunler u on u.id=l.urun_id
    left join erp.magaza_iadeleri i on i.belge_id=l.belge_id and i.urun_id=l.urun_id where s.anahtar=${anahtar}`),
  );
  if (!rows.length) notFound();
  async function talep(fd: FormData) {
    "use server";
    const g = z
      .object({
        urun: z.uuid(),
        adet: z.coerce.number().int().positive().max(99),
        tur: z.enum(["iade", "degisim"]),
        neden: z.string().trim().min(3).max(500),
      })
      .parse(Object.fromEntries(fd));
    await kiraciIslemi(baglam, async (tx) => {
      await tx.execute(
        sql`select b.id from erp.belgeler b join erp.magaza_siparisleri s on s.belge_id=b.id where s.anahtar=${anahtar} for update of b`,
      );
      await tx.execute(sql`insert into erp.magaza_iadeleri(firma_id,belge_id,urun_id,miktar,tur,neden)
      select s.firma_id,s.belge_id,l.urun_id,${g.adet},${g.tur},${g.neden} from erp.magaza_siparisleri s join erp.belgeler b on b.id=s.belge_id
      join erp.magaza_kalemleri l on l.belge_id=s.belge_id where s.anahtar=${anahtar} and l.urun_id=${g.urun} and l.miktar>=${g.adet} and b.durum<>'iptal' on conflict do nothing`);
    });
    revalidatePath("/vitrin/[firma]/siparisim/[anahtar]", "page");
  }
  return (
    <main className="mx-auto max-w-xl space-y-5 p-5">
      <Link className="inline-block rounded-lg border p-2" href={"/vitrin/"+firma}>← Mağazaya dön</Link><h1 className="text-3xl font-bold">Siparişim · {rows[0]!.no}</h1>
      {rows.map((r) => (
        <article className="space-y-3 rounded-xl border p-4" key={r.id}>
          <h2>
            {r.ad} · {r.adet} adet
          </h2>
          {r.iptal ? (
            <p>Sipariş iptal edildi.</p>
          ) : r.durum ? (
            <p>Talep durumu · {r.durum}</p>
          ) : (
            <form action={talep} className="grid gap-3">
              <input type="hidden" name="urun" value={r.id} />
              <label>
                Talep türü{" "}
                <select name="tur">
                  <option value="iade">İade</option>
                  <option value="degisim">Değişim</option>
                </select>
              </label>
              <label>
                Adet{" "}
                <input
                  type="number"
                  name="adet"
                  min="1"
                  max={r.adet}
                  defaultValue="1"
                  required
                />
              </label>
              <label>
                Açıklama{" "}
                <textarea
                  name="neden"
                  required
                  minLength={3}
                  maxLength={500}
                  className="w-full rounded border p-2"
                />
              </label>
              <button className="rounded bg-primary p-2 text-primary-foreground">
                Talep oluştur
              </button>
            </form>
          )}
        </article>
      ))}
    </main>
  );
}
