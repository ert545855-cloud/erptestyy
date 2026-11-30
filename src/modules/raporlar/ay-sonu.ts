import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db";
import type { TabloSutunu } from "@/lib/pdf";
import { stokDegeriRaporu } from "./servis";

/** "2026-11" → ayın ilk ve son günü */
export function ayAraligi(ay: string): { baslangic: string; bitis: string } {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ay)) throw new Error("Ay YYYY-AA biçiminde olmalı");
  const [y, m] = ay.split("-").map(Number) as [number, number];
  const son = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { baslangic: `${ay}-01`, bitis: `${ay}-${String(son).padStart(2, "0")}` };
}

const satirlar = <T,>(r: unknown) => r as unknown as T[];

export type KdvSatiri = { oran: number; matrahKurus: number; kdvKurus: number; belge: number };

/**
 * Ayın KDV özeti: onaylı (iptal edilmemiş) satış ve alış faturalarının oran bazında matrah ve KDV'si.
 * İade faturası ayrı tür olmadığından iptaller düşülür; KDV beyannamesi yerine geçmez, müşavire ön kontrol içindir.
 */
export async function kdvOzeti(tx: Tx, ay: string) {
  const { baslangic, bitis } = ayAraligi(ay);
  const r = satirlar<{ yon: "satis" | "alis"; oran: number; matrah: string; kdv: string; belge: string }>(
    await tx.execute(sql`
      select b.yon, s.kdv_orani as oran, sum(s.tutar_kurus) as matrah, sum(s.kdv_tutari_kurus) as kdv, count(distinct b.id) as belge
      from erp.belgeler b join erp.belge_satirlari s on s.belge_id = b.id
      where b.tur = 'fatura' and b.durum in ('onaylandi', 'donusturuldu') and b.deleted_at is null
        and b.tarih between ${baslangic}::date and ${bitis}::date
      group by b.yon, s.kdv_orani order by b.yon, s.kdv_orani`),
  );
  const ayir = (yon: "satis" | "alis"): KdvSatiri[] =>
    r.filter((x) => x.yon === yon).map((x) => ({ oran: x.oran, matrahKurus: Number(x.matrah), kdvKurus: Number(x.kdv), belge: Number(x.belge) }));
  const satis = ayir("satis");
  const alis = ayir("alis");
  const hesaplanan = satis.reduce((t, x) => t + x.kdvKurus, 0);
  const indirilecek = alis.reduce((t, x) => t + x.kdvKurus, 0);
  return { satis, alis, hesaplanan, indirilecek, fark: hesaplanan - indirilecek };
}

type Sayfa = { baslik: string; sutunlar: TabloSutunu[]; satirlar: Record<string, unknown>[]; not?: string };

/** Mali müşavire gönderilecek ay sonu paketi: KDV özeti, faturalar, tahsilat/ödemeler, kasa, cari bakiyeler, kesintiler, stok */
export async function aySonuPaketi(tx: Tx, ay: string): Promise<Sayfa[]> {
  const { baslangic, bitis } = ayAraligi(ay);
  const kdv = await kdvOzeti(tx, ay);

  const faturalar = async (yon: "satis" | "alis") =>
    satirlar<Record<string, unknown>>(
      await tx.execute(sql`
        select b.tarih, b.belge_no, e.belge_no as ebelge_no,
               case e.tur when 'efatura' then 'e-Fatura' when 'earsiv' then 'e-Arşiv' else '' end as ebelge_tur,
               c.unvan as cari, coalesce(c.vergi_no, c.tc_kimlik_no) as vkn, c.vergi_dairesi,
               b.ara_toplam_kurus - b.iskonto_kurus as matrah, b.kdv_toplam_kurus as kdv, b.genel_toplam_kurus as toplam,
               case b.durum when 'iptal' then 'İptal' else 'Geçerli' end as durum
        from erp.belgeler b
        left join erp.cariler c on c.id = b.cari_id
        left join erp.e_belgeler e on e.belge_id = b.id and e.durum = 'gonderildi'
        where b.tur = 'fatura' and b.yon = ${yon} and b.durum in ('onaylandi', 'donusturuldu', 'iptal') and b.deleted_at is null
          and b.tarih between ${baslangic}::date and ${bitis}::date
        order by b.tarih, b.belge_no`),
    );
  const faturaSutunlari: TabloSutunu[] = [
    { baslik: "Tarih", anahtar: "tarih", tip: "tarih" },
    { baslik: "Belge no", anahtar: "belge_no" },
    { baslik: "e-Belge", anahtar: "ebelge_tur" },
    { baslik: "e-Belge no", anahtar: "ebelge_no" },
    { baslik: "Cari", anahtar: "cari" },
    { baslik: "VKN/TCKN", anahtar: "vkn" },
    { baslik: "Vergi dairesi", anahtar: "vergi_dairesi" },
    { baslik: "Matrah", anahtar: "matrah", tip: "para" },
    { baslik: "KDV", anahtar: "kdv", tip: "para" },
    { baslik: "Toplam", anahtar: "toplam", tip: "para" },
    { baslik: "Durum", anahtar: "durum" },
  ];

  const tahsilatlar = satirlar<Record<string, unknown>>(
    await tx.execute(sql`
      select t.tarih, c.unvan as cari, case t.yon when 'tahsilat' then 'Tahsilat' else 'Ödeme' end as yon,
             case t.yontem when 'nakit' then 'Nakit' when 'havale' then 'Havale/EFT' when 'kredi_karti' then 'Kredi kartı' else 'Çek' end as yontem,
             t.tutar_kurus as tutar, t.cek_no, t.cek_vade, t.aciklama
      from erp.tahsilat_odemeler t join erp.cariler c on c.id = t.cari_id
      where t.deleted_at is null and t.tarih between ${baslangic}::date and ${bitis}::date
      order by t.tarih`),
  );
  const kasa = satirlar<Record<string, unknown>>(
    await tx.execute(sql`
      select h.tarih, k.ad as hesap, h.kaynak_tip, h.tutar_kurus as tutar, h.aciklama
      from erp.kasa_hareketleri h join erp.kasa_hesaplari k on k.id = h.hesap_id
      where h.tarih between ${baslangic}::date and ${bitis}::date
      order by k.ad, h.tarih`),
  );
  const bakiyeler = satirlar<Record<string, unknown>>(
    await tx.execute(sql`
      select c.kod, c.unvan, coalesce(c.vergi_no, c.tc_kimlik_no) as vkn,
             coalesce(sum(h.borc_kurus), 0) as borc, coalesce(sum(h.alacak_kurus), 0) as alacak,
             coalesce(sum(h.borc_kurus - h.alacak_kurus), 0) as bakiye
      from erp.cariler c left join erp.cari_hareketler h on h.cari_id = c.id and h.tarih <= ${bitis}::date
      where c.deleted_at is null
      group by c.id having coalesce(sum(h.borc_kurus - h.alacak_kurus), 0) <> 0
      order by c.unvan`),
  );
  const kesintiler = satirlar<Record<string, unknown>>(
    await tx.execute(sql`
      select (coalesce(es.tarih, es.created_at) at time zone 'Europe/Istanbul')::date as tarih, m.ad as kanal, es.uzak_no, es.toplam_kurus as toplam,
             es.komisyon_kurus as komisyon, es.kargo_kurus as kargo, es.hizmet_kurus as hizmet, es.hakedis_kurus as hakedis,
             case es.kesinti_kaynagi when 'gercek' then 'Kanal kaydı' else 'Tahmini' end as kaynak
      from erp.eticaret_siparisleri es join erp.eticaret_magazalari m on m.id = es.magaza_id
      where es.durum <> 'hata' and (coalesce(es.tarih, es.created_at) at time zone 'Europe/Istanbul')::date between ${baslangic}::date and ${bitis}::date
      order by 1`),
  );
  const stok = await stokDegeriRaporu(tx);

  const kdvSatirlari = [
    ...kdv.satis.map((x) => ({ taraf: "Satış (hesaplanan)", oran: `%${x.oran}`, belge: x.belge, matrah: x.matrahKurus, kdv: x.kdvKurus })),
    ...kdv.alis.map((x) => ({ taraf: "Alış (indirilecek)", oran: `%${x.oran}`, belge: x.belge, matrah: x.matrahKurus, kdv: x.kdvKurus })),
    { taraf: kdv.fark >= 0 ? "Ödenecek KDV (ön hesap)" : "Devreden KDV (ön hesap)", oran: "", belge: "", matrah: null, kdv: Math.abs(kdv.fark) },
  ];

  return [
    {
      baslik: "KDV özeti",
      sutunlar: [
        { baslik: "Taraf", anahtar: "taraf" },
        { baslik: "Oran", anahtar: "oran" },
        { baslik: "Belge sayısı", anahtar: "belge" },
        { baslik: "Matrah", anahtar: "matrah", tip: "para" },
        { baslik: "KDV", anahtar: "kdv", tip: "para" },
      ],
      satirlar: kdvSatirlari,
      not: `${baslangic} – ${bitis}. Onaylı faturalardan hesaplanmıştır; tevkifat, istisna ve önceki dönem devri dahil değildir.`,
    },
    { baslik: "Satış faturaları", sutunlar: faturaSutunlari, satirlar: await faturalar("satis") },
    { baslik: "Alış faturaları", sutunlar: faturaSutunlari, satirlar: await faturalar("alis") },
    {
      baslik: "Tahsilat ve ödemeler",
      sutunlar: [
        { baslik: "Tarih", anahtar: "tarih", tip: "tarih" },
        { baslik: "Cari", anahtar: "cari" },
        { baslik: "Tür", anahtar: "yon" },
        { baslik: "Yöntem", anahtar: "yontem" },
        { baslik: "Tutar", anahtar: "tutar", tip: "para" },
        { baslik: "Çek no", anahtar: "cek_no" },
        { baslik: "Çek vadesi", anahtar: "cek_vade", tip: "tarih" },
        { baslik: "Açıklama", anahtar: "aciklama" },
      ],
      satirlar: tahsilatlar,
    },
    {
      baslik: "Kasa ve banka",
      sutunlar: [
        { baslik: "Tarih", anahtar: "tarih", tip: "tarih" },
        { baslik: "Hesap", anahtar: "hesap" },
        { baslik: "Kaynak", anahtar: "kaynak_tip" },
        { baslik: "Tutar", anahtar: "tutar", tip: "para" },
        { baslik: "Açıklama", anahtar: "aciklama" },
      ],
      satirlar: kasa,
    },
    {
      baslik: "Cari bakiyeler",
      sutunlar: [
        { baslik: "Kod", anahtar: "kod" },
        { baslik: "Unvan", anahtar: "unvan" },
        { baslik: "VKN/TCKN", anahtar: "vkn" },
        { baslik: "Borç", anahtar: "borc", tip: "para" },
        { baslik: "Alacak", anahtar: "alacak", tip: "para" },
        { baslik: "Bakiye", anahtar: "bakiye", tip: "para" },
      ],
      satirlar: bakiyeler,
      not: `${bitis} itibarıyla. Pozitif bakiye: cari bize borçlu.`,
    },
    {
      baslik: "Pazaryeri kesintileri",
      sutunlar: [
        { baslik: "Tarih", anahtar: "tarih", tip: "tarih" },
        { baslik: "Kanal", anahtar: "kanal" },
        { baslik: "Sipariş no", anahtar: "uzak_no" },
        { baslik: "Sipariş tutarı", anahtar: "toplam", tip: "para" },
        { baslik: "Komisyon", anahtar: "komisyon", tip: "para" },
        { baslik: "Kargo", anahtar: "kargo", tip: "para" },
        { baslik: "Hizmet bedeli", anahtar: "hizmet", tip: "para" },
        { baslik: "Hakediş", anahtar: "hakedis", tip: "para" },
        { baslik: "Kaynak", anahtar: "kaynak" },
      ],
      satirlar: kesintiler,
      not: "Tutarlar KDV dahildir. Komisyon faturalarının asılları kanal panelinden alınmalıdır.",
    },
    {
      baslik: "Stok değeri",
      sutunlar: [
        { baslik: "Stok kodu", anahtar: "stokKodu" },
        { baslik: "Ürün", anahtar: "ad" },
        { baslik: "Miktar", anahtar: "miktar", tip: "miktar" },
        { baslik: "Alış fiyatı", anahtar: "alisFiyatiKurus", tip: "para" },
        { baslik: "Değer", anahtar: "degerKurus", tip: "para" },
      ],
      satirlar: stok.satirlar as unknown as Record<string, unknown>[],
      not: "Rapor alındığı andaki stok, son alış fiyatıyla.",
    },
  ];
}
