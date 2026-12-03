import "server-only";
import { resolveTxt } from "node:dns/promises";
import { kiraciIslemi } from "@/db";
import { sql } from "drizzle-orm";
import { sistemIslemi } from "@/db";

export async function dogrulanmisMagaza(alan: string) {
  const [firma] = await sistemIslemi((tx) =>
    tx.execute<{ slug: string }>(sql`
    select f.alt_alan_adi as slug from erp.magaza_alanlari a
    join erp.firmalar f on f.id = a.firma_id
    where a.alan = ${alan} and a.dogrulandi and f.deleted_at is null and f.durum = 'aktif'
    limit 1
  `),
  );
  return firma?.slug;
}

// Caddy satın alınan alanı ilk kez gördüğünde, sağlayıcının yerleştirdiği TXT
// kaydını denetler. Doğrulanmamış adlar için sertifika alınmaz.
export async function satinAlinanAlaniDogrula(alan: string) {
  const adaylar = await sistemIslemi((tx) =>
    tx.execute<{ id: string; firma_id: string; kod: string }>(sql`
    select a.id, a.firma_id, a.kod from erp.magaza_alanlari a join erp.firmalar f on f.id=a.firma_id
    where a.alan=${alan} and not a.dogrulandi and a.islem_no is not null
      and f.durum='aktif' and f.deleted_at is null
  `),
  );
  if (!adaylar.length) return false;
  const txt = await resolveTxt(`_swipeverse.${alan}`).catch(() => []);
  const aday = adaylar.find((row) =>
    txt.some((parts) => parts.join("") === row.kod),
  );
  if (!aday) return false;
  const sonuc = await kiraciIslemi(
    { firmaId: aday.firma_id, kullaniciId: null },
    (tx) =>
      tx.execute(sql`
    update erp.magaza_alanlari set dogrulandi=true where id=${aday.id} and alan=${alan} and kod=${aday.kod}
    returning id
  `),
  );
  return sonuc.length === 1;
}
