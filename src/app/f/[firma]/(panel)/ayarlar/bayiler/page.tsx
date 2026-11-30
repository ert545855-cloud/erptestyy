import Link from "next/link";
import { and, asc, isNull, sql } from "drizzle-orm";
import { cariler } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { bayiListesi } from "@/modules/bayi/servis";
import { mesajKanallari } from "@/modules/mesaj/servis";
import { Kopyala } from "@/components/kopyala";
import { Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, Rozet, SayfaBasligi } from "@/components/ui";
import { tl } from "@/lib/para";
import { tarihSaatYazi } from "@/lib/tarih";
import { BayiFormu, BayiIslemleri } from "./formlar";

export const metadata = { title: "Bayi portalı" };

export default async function Bayiler({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ayarlar");
  const duzenler = izinVar(k, "ayarlar", "duzenle") && !k.saltOkunur;
  const v = await kiraciOku(k, async (tx) => ({
    liste: await bayiListesi(tx),
    cariler: await tx
      .select({ id: cariler.id, unvan: cariler.unvan })
      .from(cariler)
      .where(and(isNull(cariler.deletedAt), sql`${cariler.tip} in ('musteri','her_ikisi')`, sql`not exists (select 1 from erp.bayiler b where b.cari_id = "cariler"."id")`))
      .orderBy(asc(cariler.unvan)),
    mesajVar: (await mesajKanallari(tx)).length > 0,
  }));

  return (
    <>
      <SayfaBasligi
        baslik="Bayi portalı"
        aciklama="Bayileriniz kendilerine özel bağlantıyla ürünlerinizi kendi iskontolu fiyatlarıyla görür, sipariş verir ve hesap özetini izler. Siparişler taslak satış siparişi olarak düşer; siz onaylarsınız."
      >
        <Link href={`${k.taban}/ayarlar`} className="text-sm text-primary">← Ayarlar</Link>
      </SayfaBasligi>
      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        {duzenler && (
          <Kart className="h-fit">
            <KartBaslik>
              <KartAdi>Bayi ekle</KartAdi>
              <KartAciklama>Müşteri tipindeki bir cariyi bayi yapın.</KartAciklama>
            </KartBaslik>
            <KartIcerik>
              <BayiFormu cariler={v.cariler} />
            </KartIcerik>
          </Kart>
        )}
        <div className="space-y-3">
          {v.liste.map(({ b, unvan, url }) => (
            <Kart key={b.id}>
              <KartIcerik className="space-y-3 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`${k.taban}/cariler/${b.cariId}`} className="font-semibold hover:underline">
                    {unvan}
                  </Link>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Rozet tur="varsayilan">%{(b.iskontoX100 / 100).toLocaleString("tr-TR")} iskonto</Rozet>
                    {b.minSiparisKurus > 0 && <Rozet tur="gri">en az {tl(b.minSiparisKurus)}</Rozet>}
                    <Rozet tur={b.aktif ? "basari" : "gri"}>{b.aktif ? "Açık" : "Kapalı"}</Rozet>
                  </div>
                </div>
                {duzenler && <Kopyala metin={url} etiket="Bayiye özel bağlantı (kimseyle paylaşmayın)" />}
                <p className="text-xs text-muted-foreground">Son giriş: {b.sonGiris ? tarihSaatYazi(b.sonGiris) : "henüz girmedi"}</p>
                {duzenler && <BayiIslemleri id={b.id} aktif={b.aktif} mesajVar={v.mesajVar} />}
              </KartIcerik>
            </Kart>
          ))}
          {v.liste.length === 0 && <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Henüz bayi yok.</p>}
        </div>
      </div>
    </>
  );
}
