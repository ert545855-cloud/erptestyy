import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { belgeler, cariler, eticaretSiparisleri } from "@/db/schema";
import { mesajKuyrugaEkle, otomatikMesajAcik } from "@/modules/mesaj/servis";
import { KullaniciHatasi } from "@/lib/islem";
import { belgeDonustur, belgeOnayla } from "@/modules/satis/servis";
import type { OlayToplayici } from "@/eklentiler/olaylar";
import { takipAdresi } from "@/lib/kargo-takip";

type B = Parameters<typeof belgeOnayla>[1];

export const HAZIRLIK_DURUMLARI = {
  bekliyor: "Hazırlanacak",
  toplandi: "Toplandı",
  paketlendi: "Paketlendi",
  kargolandi: "Kargoya verildi",
} as const;
export type HazirlikDurumu = keyof typeof HAZIRLIK_DURUMLARI;

/** Kanal iptal/iade durumları: bu siparişler hazırlanmaz */
const IPTAL = ["Cancelled", "Returned", "UnSupplied", "CANCELLED", "cancelled", "refunded", "failed", "Split"];

export type HazirlikSatiri = { raf?:string|null;varyant?:string|null;resim?:string|null;urunId: string | null; ad: string; stokKodu: string | null; barkod: string | null; miktar: number };
export type HazirlikSiparisi = {
  id: string;
  kanal: string;
  platform: string;
  no: string | null;
  musteri: string | null;
  tarih: Date | null;
  hazirlik: HazirlikDurumu;
  belgeId: string | null;
  belgeTuru: string | null;
  kargoFirmasi: string | null;
  takipNo: string | null;
  kargoGonderiId: string | null;
  kargoEtiketUrl: string | null;
  kargoTakipUrl: string | null;
  satirlar: HazirlikSatiri[];
};

/**
 * Hazırlanacak kanal siparişleri (ERP'ye aktarılmış, iptal edilmemiş). kargolandi dahil edilmez; son 3 günün
 * kargolananları ayrıca istenebilir.
 */
export async function hazirlikListesi(tx: Tx, { kargolananlar = false }: { kargolananlar?: boolean } = {}): Promise<HazirlikSiparisi[]> {
  const r = (await tx.execute(sql`
    select es.id, m.ad as kanal, m.platform, es.uzak_no, es.musteri, es.tarih, es.hazirlik, es.belge_id, b.tur as belge_turu,
           es.kargo_firmasi, es.takip_no, es.kargo_gonderi_id, es.kargo_etiket_url, es.kargo_takip_url,
           coalesce(json_agg(json_build_object('urunId', bs.urun_id, 'ad', coalesce(u.ad, bs.aciklama), 'stokKodu', u.stok_kodu,
                    'raf',u.raf,'varyant',u.varyant,'resim',u.gorsel_url,'barkod', u.barkod, 'miktar', bs.miktar::float) order by bs.sira) filter (where bs.id is not null), '[]') as satirlar
    from erp.eticaret_siparisleri es
    join erp.eticaret_magazalari m on m.id = es.magaza_id
    left join erp.belgeler b on b.id = es.belge_id
    left join erp.belge_satirlari bs on bs.belge_id = es.belge_id
    left join erp.urunler u on u.id = bs.urun_id
    where es.durum = 'aktarildi'
      and coalesce(es.uzak_durum, '') not in (${sql.join(IPTAL.map((x) => sql`${x}`), sql`, `)})
      and ${kargolananlar ? sql`es.hazirlik = 'kargolandi' and es.updated_at > now() - interval '3 days'` : sql`es.hazirlik <> 'kargolandi'`}
    group by es.id, m.ad, m.platform, b.tur
    order by es.tarih asc nulls last
    limit 300`)) as unknown as {
    id: string;
    kanal: string;
    platform: string;
    uzak_no: string | null;
    musteri: string | null;
    tarih: string | null;
    hazirlik: HazirlikDurumu;
    belge_id: string | null;
    belge_turu: string | null;
    kargo_firmasi: string | null;
    takip_no: string | null;
    kargo_gonderi_id: string | null;
    kargo_etiket_url: string | null;
    kargo_takip_url: string | null;
    satirlar: HazirlikSatiri[];
  }[];
  return r.map((x) => ({
    id: x.id,
    kanal: x.kanal,
    platform: x.platform,
    no: x.uzak_no,
    musteri: x.musteri,
    tarih: x.tarih ? new Date(x.tarih) : null,
    hazirlik: x.hazirlik,
    belgeId: x.belge_id,
    belgeTuru: x.belge_turu,
    kargoFirmasi: x.kargo_firmasi,
    takipNo: x.takip_no,
    kargoGonderiId: x.kargo_gonderi_id,
    kargoEtiketUrl: x.kargo_etiket_url,
    kargoTakipUrl: x.kargo_takip_url ?? takipAdresi(x.kargo_firmasi, x.takip_no),
    satirlar: x.satirlar,
  }));
}

/** Seçilen siparişlerin ürünlerini depoda tek turda toplamak için birleştirir */
export function toplamaListesi(siparisler: HazirlikSiparisi[]) {
  const harita = new Map<string, HazirlikSatiri & { siparis: number }>();
  for (const s of siparisler) {
    for (const x of s.satirlar) {
      const anahtar = x.urunId ?? `metin:${x.ad}`;
      const v = harita.get(anahtar) ?? { ...x, miktar: 0, siparis: 0 };
      v.miktar += x.miktar;
      v.siparis++;
      harita.set(anahtar, v);
    }
  }
  return [...harita.values()].sort((a, b) => (a.stokKodu ?? a.ad).localeCompare(b.stokKodu ?? b.ad, "tr"));
}

/**
 * Siparişi faturalar: ERP'deki satış siparişi faturaya dönüştürülüp onaylanır (stok düşer, cari borçlanır).
 * Belge zaten faturaysa bir şey yapmaz. Döndürür: faturanın kimliği.
 */
export async function faturala(tx: Tx, k: B, siparisId: string, olay?: OlayToplayici): Promise<string> {
  const [es] = await tx.select().from(eticaretSiparisleri).where(eq(eticaretSiparisleri.id, siparisId));
  if (!es?.belgeId) throw new KullaniciHatasi("Siparişin ERP belgesi yok.");
  const [b] = await tx.select({ tur: belgeler.tur, durum: belgeler.durum }).from(belgeler).where(eq(belgeler.id, es.belgeId));
  if (!b) throw new KullaniciHatasi("Belge bulunamadı.");
  if (b.tur === "fatura") {
    if (b.durum === "taslak") await belgeOnayla(tx, k, es.belgeId, olay);
    return es.belgeId;
  }
  if (b.durum === "taslak") await belgeOnayla(tx, k, es.belgeId, olay);
  const faturaId = await belgeDonustur(tx, k, es.belgeId, "fatura");
  await belgeOnayla(tx, k, faturaId, olay);
  // Kanal siparişi artık faturayı gösterir (net kâr ve nakit akışı satırları buradan okur)
  await tx.update(eticaretSiparisleri).set({ belgeId: faturaId }).where(eq(eticaretSiparisleri.id, siparisId));
  return faturaId;
}

const SIRA: HazirlikDurumu[] = ["bekliyor", "toplandi", "paketlendi", "kargolandi"];

/** Hazırlık durumunu ilerletir (geri alma: bir önceki duruma). Paketlenirken istenirse faturalar. */
export async function durumDegistir(
  tx: Tx,
  k: B,
  idler: string[],
  yeni: HazirlikDurumu,
  ek: { faturala?: boolean; kargoFirmasi?: string | null; takipNo?: string | null } = {},
  olay?: OlayToplayici,
) {
  if (idler.length === 0) throw new KullaniciHatasi("Sipariş seçin.");
  const liste = await tx.select().from(eticaretSiparisleri).where(inArray(eticaretSiparisleri.id, idler));
  if (liste.length !== idler.length) throw new KullaniciHatasi("Sipariş bulunamadı.");
  let faturalanan = 0;
  for (const s of liste) {
    if (s.durum !== "aktarildi") throw new KullaniciHatasi(`#${s.uzakNo}: ürünleri eşleşmemiş sipariş hazırlanamaz.`);
    const fark = SIRA.indexOf(yeni) - SIRA.indexOf(s.hazirlik as HazirlikDurumu);
    if (fark === 0) continue;
    if (fark < -1) throw new KullaniciHatasi(`#${s.uzakNo}: bir adımdan fazla geri alınamaz.`);
    if (yeni === "kargolandi" && !(ek.takipNo ?? s.takipNo) && !(ek.kargoFirmasi ?? s.kargoFirmasi)) {
      // Takip numarası zorunlu değil ama kargo firması bilinmeli
      throw new KullaniciHatasi("Kargo firmasını girin.");
    }
    if (ek.faturala && (yeni === "paketlendi" || yeni === "kargolandi")) {
      await faturala(tx, k, s.id, olay);
      faturalanan++;
    }
    await tx
      .update(eticaretSiparisleri)
      .set({
        hazirlik: yeni,
        ...(yeni === "paketlendi" ? { paketlenmeAt: new Date() } : {}),
        ...(ek.kargoFirmasi !== undefined ? { kargoFirmasi: ek.kargoFirmasi } : {}),
        ...(ek.takipNo !== undefined ? { takipNo: ek.takipNo } : {}),
      })
      .where(and(eq(eticaretSiparisleri.id, s.id)));

    // Müşteriye kargo bildirimi (SMS/WhatsApp bağlıysa ve ayar açıksa; işlem bitince gönderilir)
    if (yeni === "kargolandi" && s.cariId && (await otomatikMesajAcik(tx, "kargoBildirimi", true))) {
      const [c] = await tx.select({ telefon: cariler.telefon, unvan: cariler.unvan }).from(cariler).where(eq(cariler.id, s.cariId));
      const firma = (ek.kargoFirmasi ?? s.kargoFirmasi) || "kargo";
      const takip = ek.takipNo ?? s.takipNo;
      await mesajKuyrugaEkle(tx, {
        firmaId: s.firmaId,
        kanal: "otomatik",
        alici: c?.telefon,
        metin: `${s.uzakNo ? `#${s.uzakNo} numaralı ` : ""}siparişiniz ${firma} ile kargoya verildi.${takip ? ` Takip no: ${takip}` : ""}${
          (s.kargoTakipUrl ?? takipAdresi(firma, takip)) ? ` ${s.kargoTakipUrl ?? takipAdresi(firma, takip)}` : ""
        }`,
        kaynak: "kargo",
        cariId: s.cariId,
        kullaniciId: k.kullanici.id,
      });
    }
  }
  return { faturalanan };
}
