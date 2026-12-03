"use server";
import { resolveTxt } from "node:dns/promises";
import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { kiraciIslemiYap, aktifSlug, tabanYol } from "@/modules/kiraci/baglam";
import { alanAdi } from "@/modules/magaza/alan/ad";
import { satinAlmaBaglantisi } from "@/modules/magaza/alan/entri";
import { env } from "@/lib/env";

async function sonuc(mesaj: string): Promise<never> {
  redirect(
    `${tabanYol(await aktifSlug())}/magaza/alan?bilgi=${encodeURIComponent(mesaj)}`,
  );
}

export async function alanEkle(form: FormData) {
  let alan: string;
  try {
    alan = alanAdi(String(form.get("alan") ?? ""), env().ROOT_DOMAIN);
  } catch {
    return sonuc("Geçerli bir özel alan adı girin.");
  }
  const kayit = await kiraciIslemiYap("ayarlar", "duzenle", async (tx, k) => {
    const [row] = await tx.execute<{
      id: string;
      kod: string;
      dogrulandi: boolean;
    }>(sql`
      insert into erp.magaza_alanlari (firma_id, alan) values (${k.firma.id}, ${alan})
      on conflict (firma_id, alan) do update set alan = excluded.alan returning id, kod, dogrulandi
    `);
    return { ...row!, firma: k.firma.id };
  });
  if (form.get("islem") === "satin-al" && !kayit.dogrulandi) {
    let baglanti;
    try {
      baglanti = await satinAlmaBaglantisi(alan, kayit.kod, kayit.firma);
    } catch {
      return sonuc(
        "Satın alma ekranı açılamadı. Sağlayıcı ayarlarını kontrol edin veya mevcut alanınızı bağlayın.",
      );
    }
    await kiraciIslemiYap("ayarlar", "duzenle", (tx) =>
      tx.execute(sql`
      update erp.magaza_alanlari set islem_no=${baglanti.jobId} where id=${kayit.id}
    `),
    );
    redirect(baglanti.url);
  }
  return sonuc("DNS kayıtlarını ekleyip alanı doğrulayın.");
}

export async function alanDogrula(form: FormData) {
  const id = String(form.get("id") ?? "");
  const alan = await kiraciIslemiYap("ayarlar", "duzenle", async (tx) => {
    const [r] = await tx.execute<{ alan: string; kod: string }>(
      sql`select alan, kod from erp.magaza_alanlari where id=${id}`,
    );
    return r;
  });
  if (!alan) return sonuc("Alan kaydı bulunamadı.");
  // Alıcı satın alma ekranında başka ad seçerse bu ad da aynı TXT kaydı ile doğrulanabilir.
  let hedef: string;
  try {
    hedef = alanAdi(String(form.get("hedef") || alan.alan), env().ROOT_DOMAIN);
  } catch {
    return sonuc("Geçersiz alan adı.");
  }
  const kayitlar = await resolveTxt(`_swipeverse.${hedef}`).catch(() => []);
  if (!kayitlar.some((parcalar) => parcalar.join("") === alan.kod)) {
    return sonuc(
      "TXT kaydı henüz görülmüyor. DNS yayılımından sonra tekrar deneyin.",
    );
  }
  const kaydedildi = await kiraciIslemiYap("ayarlar", "duzenle", async (tx) => {
    const sonuc =
      await tx.execute(sql`update erp.magaza_alanlari set alan=${hedef}, dogrulandi=true
      where id=${id} and kod=${alan.kod} returning id`);
    return sonuc.length > 0;
  }).catch((e: unknown) => {
    const err = e as { cause?: { code?: string }; code?: string };
    if ((err.cause?.code ?? err.code) === "23505") return false;
    throw e;
  });
  return sonuc(
    kaydedildi
      ? "Alan doğrulandı. DNS yönlendirmesi tamamlandığında mağaza açılır."
      : "Alan başka bir bağlantıda kullanılıyor veya kayıt değişti.",
  );
}

export async function alanKaldir(form: FormData) {
  const id = String(form.get("id") ?? "");
  await kiraciIslemiYap("ayarlar", "duzenle", (tx) =>
    tx.execute(sql`delete from erp.magaza_alanlari where id=${id}`),
  );
  return sonuc("Alan bağlantısı kaldırıldı.");
}
