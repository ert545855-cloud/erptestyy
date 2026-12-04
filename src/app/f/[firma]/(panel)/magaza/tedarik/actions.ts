"use server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { redirect } from "next/navigation";
import { kiraciIslemi, type Tx } from "@/db";
import { aktifSlug, kiraciGetir, islemIzni } from "@/modules/kiraci/baglam";
import { sifrele, coz } from "@/lib/sifreleme";
import {
  cjSiparis,
  cjTakip,
  oturumAc,
  stokOku,
  CJReddetti,
  TedarikHatasi,
} from "@/modules/magaza/tedarik/cj";

async function hesap(tx: Tx) {
  const [row] = await tx.execute<{ token: string; hesap: string }>(
    sql`select token,hesap from erp.cj_baglantilari where son_gecerlilik > now()`,
  );
  if (!row)
    throw new TedarikHatasi("CJ bağlantısını API anahtarıyla yenileyin.");
  return { token: coz(row.token), id: row.hesap };
}
const adresSema = z.object({
  shippingCountryCode: z.string().regex(/^[A-Z]{2}$/),
  shippingCountry: z.string().trim().min(1).max(50),
  shippingProvince: z.string().trim().min(1).max(50),
  shippingCity: z.string().trim().min(1).max(50),
  shippingZip: z.string().trim().max(20),
  logisticName: z.string().trim().min(1).max(50),
});

export async function tedarikIsle(form: FormData) {
  const k = await kiraciGetir(await aktifSlug());
  islemIzni(k, "ayarlar", "duzenle");
  islemIzni(k, "satis", "duzenle");
  const firma = k.firma.id;
  const op = form.get("islem");
  let mesaj = "Kaydedildi.";
  try {
    if (op === "bagla") {
      const anahtar = z
        .string()
        .trim()
        .min(8)
        .max(200)
        .parse(form.get("apiKey"));
      const cj = await oturumAc(anahtar);
      await kiraciIslemi(k.db, async (tx) => {
        const kayit =
          await tx.execute(sql`insert into erp.cj_baglantilari(firma_id,hesap,token,son_gecerlilik)
          values (${firma},${cj.openId},${sifrele(cj.accessToken)},${cj.accessTokenExpiryDate.toISOString()})
          on conflict (firma_id) do update set token=excluded.token,son_gecerlilik=excluded.son_gecerlilik
          where erp.cj_baglantilari.hesap=excluded.hesap returning firma_id`);
        if (!kayit.length)
          throw new TedarikHatasi(
            "Mevcut bağlantı için aynı CJ hesabını kullanın.",
          );
      });
      mesaj = "CJ hesabı doğrulandı.";
    } else if (op === "esle") {
      const vid = z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9-]{1,50}$/)
        .parse(form.get("vid"));
      const id = z.uuid().parse(form.get("urun"));
      await kiraciIslemi(k.db, async (tx) => {
        const { token } = await hesap(tx);
        const stok = await stokOku(token, vid);
        const rows =
          await tx.execute(sql`update erp.magaza_urunleri set kaynak_tarih=now(),onceki_stok=tedarik_stok,tedarik_ref=${vid},
          tedarik_stok=greatest(0,${stok}::int - (select coalesce(sum(l.miktar),0)
          from erp.magaza_kalemleri l join erp.belgeler b on b.firma_id=l.firma_id and b.id=l.belge_id
          left join erp.cj_gonderileri g on g.firma_id=l.firma_id and g.belge_id=l.belge_id
          where l.firma_id=${firma} and l.tedarik_ref=${vid} and g.cj_id is null and b.durum <> 'iptal'))
          where firma_id=${firma} and urun_id=${id} and kaynak is null returning urun_id`);
        if (!rows.length)
          throw new TedarikHatasi("Önce ürünü mağaza kataloğuna ekleyin.");
      });
      mesaj = "CJ varyantı eşlendi ve Çin deposundaki stok güncellendi.";
    } else if (op === "ilet" || op === "takip") {
      const id = z.uuid().parse(form.get("belge"));
      const siparisNo = "SV-" + id;
      const { token, id: hesapId } = await kiraciIslemi(k.db, hesap);
      if (op === "ilet") {
        const adres = adresSema.parse(Object.fromEntries(form));
        const veri = await kiraciIslemi(k.db, async (tx) => {
          const [s] = await tx.execute<{
            ad: string;
            adres: string;
            telefon: string;
          }>(sql`select s.ad,s.adres,s.telefon
            from erp.magaza_siparisleri s join erp.belgeler b on b.id=s.belge_id and b.firma_id=s.firma_id
            left join erp.odeme_linkleri o on o.id=s.odeme_linki_id and o.firma_id=s.firma_id
            where s.firma_id=${firma} and s.belge_id=${id} and b.durum <> 'iptal'
            and (s.odeme_yontemi='kapida' or (s.odeme_yontemi='kart' and o.durum='odendi')) for update of s`);
          const products = await tx.execute<{
            vid: string;
            quantity: number;
          }>(sql`select tedarik_ref as vid,miktar as quantity
            from erp.magaza_kalemleri where firma_id=${firma} and belge_id=${id} and tedarik_ref is not null`);
          if (!s || !products.length)
            throw new TedarikHatasi("Gönderilecek tedarik kalemi bulunamadı.");
          const yeni =
            await tx.execute(sql`insert into erp.cj_gonderileri(firma_id,belge_id,hesap,durum)
            values (${firma},${id},${hesapId},'İletim kontrolü bekliyor') on conflict (firma_id,belge_id) do update set durum=excluded.durum,son_deneme=now() where erp.cj_gonderileri.durum='Reddedildi' returning belge_id`);
          if (!yeni.length)
            throw new TedarikHatasi(
              "Bu sipariş için önce CJ durumunu sorgulayın.",
            );
          return {
            ...adres,
            shippingCustomerName: s.ad,
            shippingAddress: s.adres,
            shippingPhone: s.telefon,
            orderNumber: siparisNo,
            products,
          };
        });
        const sonuc = await cjSiparis(token, veri).catch(async (e) => {
          // Only reopen on definite input rejection; for timeouts and duplicates reconcile first.
          if (
            e instanceof CJReddetti &&
            [
              1600300, 1602001, 1602002, 1602004, 1603005, 1600200, 1606001,
            ].includes(e.kod)
          ) {
            await kiraciIslemi(k.db, (tx) =>
              tx.execute(
                sql`update erp.cj_gonderileri set durum='Reddedildi' where firma_id=${firma} and belge_id=${id} and cj_id is null`,
              ),
            );
          }
          throw e;
        });
        await kiraciIslemi(k.db, (tx) =>
          tx.execute(sql`update erp.cj_gonderileri set cj_id=${sonuc.orderId || null},
          durum=${sonuc.orderStatus || "CJ siparişi oluşturuldu"} where firma_id=${firma} and belge_id=${id}`),
        );
        mesaj = "Sipariş CJ’ye iletildi. Ödemeyi CJ hesabından tamamlayın.";
      } else {
        const [g] = await kiraciIslemi(k.db, (tx) =>
          tx.execute<{
            cj_id: string | null;
          }>(sql`select cj_id from erp.cj_gonderileri
          where firma_id=${firma} and belge_id=${id} and hesap=${hesapId}`),
        );
        if (!g) throw new TedarikHatasi("Gönderi bulunamadı.");
        const sonuc = await cjTakip(token, g.cj_id || siparisNo).catch(
          async (e) => {
            if (!g.cj_id && e instanceof CJReddetti && e.kod === 1603100) {
              await kiraciIslemi(k.db, (tx) =>
                tx.execute(sql`update erp.cj_gonderileri set durum='Reddedildi'
              where firma_id=${firma} and belge_id=${id} and cj_id is null and son_deneme < now() - interval '10 minutes'`),
              );
              throw new TedarikHatasi(
                "CJ bu siparişi bulamadı. İlk denemeden on dakika sonra tekrar sorgulayarak iletimi açabilirsiniz.",
              );
            }
            throw e;
          },
        );
        if (sonuc.orderNum !== siparisNo)
          throw new TedarikHatasi("CJ sipariş numarası doğrulanamadı.");
        await kiraciIslemi(k.db, (tx) =>
          tx.execute(sql`update erp.cj_gonderileri set cj_id=${sonuc.orderId},durum=${sonuc.orderStatus},takip=${sonuc.trackNumber || null}
          where firma_id=${firma} and belge_id=${id}`),
        );
        mesaj = "CJ sipariş ve takip bilgileri güncellendi.";
      }
    } else throw new TedarikHatasi("İşlem bulunamadı.");
  } catch (e) {
    mesaj =
      e instanceof TedarikHatasi
        ? e.message
        : e instanceof z.ZodError
          ? "Form alanlarını kontrol edin."
          : "İşlem tamamlanamadı.";
  }
  redirect(k.taban + "/magaza/tedarik?sonuc=" + encodeURIComponent(mesaj));
}
