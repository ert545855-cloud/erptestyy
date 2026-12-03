import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { odemeLinkleri } from "@/db/schema";
import { KullaniciHatasi } from "@/lib/islem";
import {
  anahtarOzeti,
  odemeAdresi,
  odemeAnahtari,
  onlineTahsilatVar,
} from "@/modules/tahsilat/servis";

export const magazaKartAcik = onlineTahsilatVar;

/** Her sipariş kendi tahsilat bağlantısını alır. Aynı tutarlı ikinci bir sipariş ilkini paylaşmaz. */
export async function magazaKartOdemesi(
  tx: Tx,
  p: { belgeId: string; firmaId: string; cariId: string; tutarKurus: number },
): Promise<string> {
  const [siparis] = await tx.execute<{
    odeme_linki_id: string | null;
    belge_no: string;
  }>(sql`
    select s.odeme_linki_id, b.belge_no from erp.magaza_siparisleri s
    join erp.belgeler b on b.id=s.belge_id and b.firma_id=s.firma_id
    where s.belge_id=${p.belgeId} and s.firma_id=${p.firmaId} and s.odeme_yontemi='kart'
      and b.cari_id=${p.cariId} and b.genel_toplam_kurus=${p.tutarKurus} for update of s
  `);
  if (!siparis)
    throw new KullaniciHatasi("Kartla ödenecek sipariş bulunamadı.");
  if (siparis.odeme_linki_id) return odemeAdresi(siparis.odeme_linki_id);
  if (p.tutarKurus < 100 || !(await magazaKartAcik(tx)))
    throw new KullaniciHatasi("Bu sipariş için kartla ödeme kullanılamıyor.");
  const id = crypto.randomUUID();
  await tx.insert(odemeLinkleri).values({
    id,
    firmaId: p.firmaId,
    cariId: p.cariId,
    tutarKurus: p.tutarKurus,
    anahtarOzeti: anahtarOzeti(odemeAnahtari(id)),
    aciklama: `Mağaza siparişi · ${siparis.belge_no}`,
    sonGecerlilik: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  await tx.execute(sql`update erp.magaza_siparisleri set odeme_linki_id=${id}
    where firma_id=${p.firmaId} and belge_id=${p.belgeId}`);
  return odemeAdresi(id);
}
