import Link from "next/link";
import { isNull } from "drizzle-orm";
import { eticaretMagazalari, eticaretSiparisleri } from "@/db/schema";
import { sql } from "drizzle-orm";
import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { KANALLAR } from "@/modules/eticaret/kanallar";
import { Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, Rozet, SayfaBasligi } from "@/components/ui";

export const metadata = { title: "E-ticaret" };

const zaman = (d: Date | null) =>
  d ? d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

export default async function Kanallar({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "eklentiler");
  const { magazalar, bugun } = await kiraciOku(k, async (tx) => ({
    magazalar: await tx.select().from(eticaretMagazalari).where(isNull(eticaretMagazalari.deletedAt)),
    bugun: await tx
      .select({ magazaId: eticaretSiparisleri.magazaId, n: sql<number>`count(*)::int` })
      .from(eticaretSiparisleri)
      .where(sql`${eticaretSiparisleri.createdAt} > now() - interval '24 hours'`)
      .groupBy(eticaretSiparisleri.magazaId),
  }));
  const sayilar = new Map(bugun.map((b) => [b.magazaId, b.n]));

  return (
    <>
      <SayfaBasligi
        baslik="E-ticaret ve pazaryerleri"
        aciklama="Her kanal ayrı bir eklentidir. Stok ERP'den kanallara gider, siparişler kanallardan ERP'ye gelir; aynı ürün tüm kanallarda tek stoktan satılır."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {KANALLAR.map((kanal) => {
          const acik = k.aktifEklentiler.has(kanal.platform);
          const m = magazalar.find((x) => x.platform === kanal.platform);
          const durum = !acik
            ? (["Eklenti kapalı", "gri"] as const)
            : !m
              ? (["Bağlı değil", "uyari"] as const)
              : m.sonHata
                ? (["Hata var", "tehlike"] as const)
                : m.aktif
                  ? (["Senkron açık", "basari"] as const)
                  : (["Durduruldu", "gri"] as const);
          return (
            <Link key={kanal.platform} href={acik ? `${k.taban}/eklentiler/kanal/${kanal.platform}` : `${k.taban}/eklentiler`} className="block">
              <Kart className="h-full transition hover:border-primary/60">
                <KartBaslik>
                  <KartAdi className="flex items-center justify-between gap-2">
                    {kanal.ad}
                    <Rozet tur={durum[1]}>{durum[0]}</Rozet>
                  </KartAdi>
                  <KartAciklama>{kanal.aciklama}</KartAciklama>
                </KartBaslik>
                <KartIcerik>
                  {m ? (
                    <dl className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <dt className="text-muted-foreground">Son 24 saat sipariş</dt>
                        <dd className="font-semibold tabular-nums">{sayilar.get(m.id) ?? 0}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Son senkron</dt>
                        <dd>{zaman(m.sonSiparisSenkron ?? m.sonStokSenkron)}</dd>
                      </div>
                      {m.sonHata && <dd className="col-span-2 line-clamp-2 text-destructive">{m.sonHata}</dd>}
                    </dl>
                  ) : (
                    <p className="text-xs text-muted-foreground">{acik ? "Bağlamak için tıklayın." : "Eklentiler sayfasından açın (Pro ve İşletme)."}</p>
                  )}
                </KartIcerik>
              </Kart>
            </Link>
          );
        })}
      </div>
    </>
  );
}
