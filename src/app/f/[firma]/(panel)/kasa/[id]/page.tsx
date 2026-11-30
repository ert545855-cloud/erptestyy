import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { kasaHesaplari } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { hesapHareketleri } from "@/modules/kasa/servis";
import { DugmeBaglanti, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { tutarYazi } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";

const KAYNAK: Record<string, string> = {
  manuel: "Manuel", tahsilat: "Tahsilat", odeme: "Ödeme", pos: "Hızlı satış", transfer: "Virman", acilis: "Açılış", iptal: "İptal",
};

export default async function HesapDetay({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "kasa");
  const v = await kiraciOku(k, async (tx) => {
    const [h] = await tx.select().from(kasaHesaplari).where(and(eq(kasaHesaplari.id, id), isNull(kasaHesaplari.deletedAt)));
    if (!h) return null;
    return { h, hareketler: await hesapHareketleri(tx, id) };
  });
  if (!v) notFound();
  const bakiye = v.hareketler.reduce((a, x) => a + x.tutarKurus, 0);
  return (
    <>
      <SayfaBasligi baslik={v.h.ad} aciklama={`Bakiye: ${tutarYazi(bakiye)} ₺ · son 300 hareket`}>
        {izinVar(k, "kasa", "disa_aktar") && (
          <DugmeBaglanti href={`/api/disa-aktar/kasa-hareketleri?bicim=xlsx&firma=${firma}&id=${id}`} tur="cerceve" boyut="kucuk" prefetch={false}>Excel</DugmeBaglanti>
        )}
      </SayfaBasligi>
      <Tablo>
        <TBaslik>
          <TSatir>
            <TB>Tarih</TB>
            <TB>Kaynak</TB>
            <TB>Açıklama</TB>
            <TB className="text-right">Giriş</TB>
            <TB className="text-right">Çıkış</TB>
          </TSatir>
        </TBaslik>
        <TGovde>
          {v.hareketler.map((h) => (
            <TSatir key={h.id}>
              <TH className="whitespace-nowrap">{tarihYazi(h.tarih)}</TH>
              <TH>{KAYNAK[h.kaynakTip] ?? h.kaynakTip}</TH>
              <TH className="text-muted-foreground">{h.aciklama}</TH>
              <TH className="text-right tabular-nums text-success">{h.tutarKurus > 0 ? tutarYazi(h.tutarKurus) : ""}</TH>
              <TH className="text-right tabular-nums text-destructive">{h.tutarKurus < 0 ? tutarYazi(-h.tutarKurus) : ""}</TH>
            </TSatir>
          ))}
        </TGovde>
      </Tablo>
    </>
  );
}
