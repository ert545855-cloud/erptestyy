"use server";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { kiraciIslemi } from "@/db";
import { belgeler, belgeSatirlari, cariler } from "@/db/schema";
import { KullaniciHatasi, hataMesaji } from "@/lib/islem";
import { env } from "@/lib/env";
import { kdvHaricFiyat, tl } from "@/lib/para";
import { bugunIso } from "@/lib/tarih";
import { firmaBul } from "@/modules/kiraci/baglam";
import { belgeNoUret } from "@/modules/satis/servis";
import { katalog, magazaBilgisi, satisaAcik } from "@/modules/magaza/katalog";
import { magazaKartOdemesi } from "@/modules/magaza/odeme";
import { odemeAdresi } from "@/modules/tahsilat/servis";
import { epostaKuyrugaEkle, kuyruguArkadaIsle } from "@/modules/eposta/servis";

const siparis = z.object({
  anahtar: z.uuid(),
  ad: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  telefon: z.string().regex(/^[+0-9() -]{7,25}$/),
  adres: z.string().trim().min(8).max(500),
  il: z.string().trim().min(1).max(80),
  ilce: z.string().trim().min(1).max(80),
  posta_kodu: z.string().regex(/^[0-9]{5}$/),
  yontem: z.enum(["kart", "kapida"]),
  sepet: z
    .array(
      z.object({
        id: z.uuid(),
        miktar: z.number().int().min(1).max(99),
        fiyat: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(50)
    .refine((kalemler) => new Set(kalemler.map((kalem) => kalem.id)).size === kalemler.length, {
      message: "Aynı ürün sepette birden fazla kez gönderilemez.",
    }),
});
export async function siparisVer(slug: string, veri: unknown) {
  try {
    const g = siparis.parse(veri);
    const f = await firmaBul(slug);
    if (!f || f.durum !== "aktif") throw new KullaniciHatasi("Mağaza kapalı.");
    const ip =
      (await headers()).get("x-real-ip") ??
      (await headers()).get("x-forwarded-for")?.split(",")[0] ??
      "local";
    const iz = createHmac("sha256", env().BETTER_AUTH_SECRET)
      .update(ip)
      .digest("hex");
    const sonuc = await kiraciIslemi(
      { firmaId: f.id, kullaniciId: null },
      async (tx) => {
        if (
          !(await magazaBilgisi(tx, true))?.yayinda ||
          !(await satisaAcik(tx))
        )
          throw new KullaniciHatasi("Mağaza sipariş almıyor.");
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${f.id + g.anahtar},0))`,
        );
        const [eski] = await tx.execute<{
          no: string;
          link: string | null;
        }>(sql`select b.belge_no as no,s.odeme_linki_id as link
        from erp.magaza_siparisleri s join erp.belgeler b on b.id=s.belge_id where s.anahtar=${g.anahtar}`);
        if (eski)
          return {
            no: eski.no,
            url: eski.link ? odemeAdresi(eski.link) : null,
          };
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${f.id + iz},0))`,
        );
        const [oran] = await tx.execute(
          sql`select count(*)::integer as n from erp.magaza_siparisleri where istemci_izi=${iz} and created_at>now()-interval '10 minutes'`,
        );
        if (Number(oran?.n) >= 10)
          throw new KullaniciHatasi(
            "Sipariş sınırına ulaştınız. Biraz sonra tekrar deneyin.",
          );
        const idler = g.sepet.map((i) => i.id);
        await tx.execute(
          sql`select urun_id from erp.magaza_urunleri where urun_id in (${sql.join(
            idler.map((id) => sql`${id}::uuid`),
            sql`,`,
          )}) order by urun_id for update`,
        );
        const urunler = await katalog(tx, true, idler);
        if (urunler.length !== idler.length)
          throw new KullaniciHatasi(
            "Sepetteki ürünler değişti. Sayfayı yenileyin.",
          );
        if (g.yontem === "kapida" && urunler.some((u) => u.ref))
          throw new KullaniciHatasi(
            "Tedarikçi ürünlerinde kartla ödeme gerekir.",
          );
        const satirlar = urunler.map((u, i) => {
          const item = g.sepet.find((p) => p.id === u.id)!;
          if (u.stok < item.miktar || u.fiyat !== item.fiyat)
            throw new KullaniciHatasi(
              u.ad + " için stok veya fiyat değişti. Sepeti güncelleyin.",
            );
          const brut = u.fiyat * item.miktar;
          const net = kdvHaricFiyat(brut, u.oran);
          return {
            firmaId: f.id,
            urunId: u.ref || u.kaynak ? null : u.id,
            aciklama: u.ad,
            sira: i + 1,
            miktar: String(item.miktar),
            birim: u.birim,
            birimFiyatKurus: kdvHaricFiyat(u.fiyat, u.oran),
            kdvOrani: u.oran,
            tutarKurus: net,
            kdvTutariKurus: brut - net,
          };
        });
        const net = satirlar.reduce((s, l) => s + l.tutarKurus, 0);
        const kdv = satirlar.reduce((s, l) => s + l.kdvTutariKurus, 0);
        if (net + kdv > 2147483647)
          throw new KullaniciHatasi("Sipariş tutarı sınırı aşıldı.");
        const [c] = await tx
          .insert(cariler)
          .values({
            firmaId: f.id,
            kod: "WEB-" + g.anahtar,
            unvan: g.ad,
            eposta: g.email,
            adres: g.adres,
            il: g.il,
            ilce: g.ilce,
            telefon: g.telefon,
          })
          .returning({ id: cariler.id });
        const tarih = bugunIso();
        const no = await belgeNoUret(tx, "siparis", "satis", tarih);
        const [b] = await tx
          .insert(belgeler)
          .values({
            firmaId: f.id,
            cariId: c!.id,
            tur: "siparis",
            yon: "satis",
            durum: "onaylandi",
            belgeNo: no,
            tarih,
            araToplamKurus: net,
            kdvToplamKurus: kdv,
            genelToplamKurus: net + kdv,
            notlar: "Online mağaza",
          })
          .returning({ id: belgeler.id });
        const belgeId = b!.id;
        await tx
          .insert(belgeSatirlari)
          .values(satirlar.map((l) => ({ ...l, belgeId })));
        await tx.execute(sql`insert into erp.magaza_siparisleri(firma_id,belge_id,anahtar,ad,email,adres,telefon,il,ilce,posta_kodu,ulke,odeme_yontemi,istemci_izi)
        values(${f.id},${belgeId},${g.anahtar},${g.ad},${g.email},${g.adres},${g.telefon},${g.il},${g.ilce},${g.posta_kodu},'TR',${g.yontem},${iz})`);
        for (const u of urunler) {
          const adet = g.sepet.find((i) => i.id === u.id)!.miktar;
          const alan = u.ref ? sql`tedarik_stok` : sql`miktar`;
          await tx.execute(
            sql`update erp.magaza_urunleri set ${alan}=${alan}-${adet},kaynak_kalan=kaynak_kalan-${adet} where urun_id=${u.id}`,
          );
          const brut = u.fiyat * adet;
          await tx.execute(sql`insert into erp.magaza_kalemleri(firma_id,belge_id,urun_id,miktar,tedarik_ref,maliyet_kurus,net_kurus,brut_kurus)
            select ${f.id},${belgeId},u.id,${adet},${u.ref},coalesce(m.kaynak_maliyet,
            case when u.alis_fiyati_kurus>0 then round(u.alis_fiyati_kurus/(case when u.kdv_dahil then 1+${u.oran}::numeric/100 else 1 end)) end),
            ${kdvHaricFiyat(brut,u.oran)},${brut} from erp.urunler u join erp.magaza_urunleri m on m.urun_id=u.id where u.id=${u.id}`);
        }
        const takip = env().APP_URL + "/vitrin/" + slug + "/siparisim/" + g.anahtar;
        const url =
          g.yontem === "kart"
            ? await magazaKartOdemesi(tx, {
                firmaId: f.id,
                belgeId,
                cariId: c!.id,
                tutarKurus: net + kdv,
              })
            : null;
        await epostaKuyrugaEkle(tx, {
          firmaId: f.id,
          alici: g.email,
          sablon: "magaza_siparisi",
          veri: {
            ad: g.ad,
            no,
            tutar: tl(net + kdv),
            yontem: url ? "Kart" : "Kapıda ödeme",
            takip,
            baglanti: url ?? env().APP_URL + "/vitrin/" + slug,
            islem: url ? "Ödemeyi tamamla" : "Mağazayı aç",
          },
        });
        return { no, url };
      },
    );
    kuyruguArkadaIsle();
    return { ok: true as const, ...sonuc };
  } catch (e) {
    return {
      ok: false as const,
      mesaj:
        e instanceof z.ZodError
          ? "Teslimat bilgilerini ve sepeti kontrol edin."
          : hataMesaji(e),
    };
  }
}
