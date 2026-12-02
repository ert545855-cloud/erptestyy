import Link from "next/link";
import { izinVar, kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { bakimPlanListesi } from "@/modules/ariza/servis";
import { PERIYOT_BIRIMLERI } from "@/modules/ariza/sema";
import { BosDurum, DugmeBaglanti, Rozet, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { tarihYazi } from "@/lib/tarih";

export const metadata = { title: "Bakım planları" };

export default async function BakimPlanlari({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ariza");
  const t = k.taban;
  const planlar = await kiraciOku(k, (tx) => bakimPlanListesi(tx));
  const yeni = izinVar(k, "ariza", "olustur") && !k.saltOkunur;
  return (
    <>
      <SayfaBasligi baslik="Periyodik bakım planları" aciklama="Vadesi gelen bakım için iş emri otomatik açılır ve sorumluya bildirim gider.">
        {yeni && <DugmeBaglanti href={`${t}/ariza/bakim/yeni`} boyut="kucuk">Yeni plan</DugmeBaglanti>}
      </SayfaBasligi>
      {planlar.length === 0 ? (
        <BosDurum baslik="Bakım planı yok" aciklama="Asansör, jeneratör, yangın sistemi, klima gibi ekipmanların periyodik bakımlarını tanımlayın.">
          {yeni && <DugmeBaglanti href={`${t}/ariza/bakim/yeni`}>İlk planı oluştur</DugmeBaglanti>}
        </BosDurum>
      ) : (
        <Tablo>
          <TBaslik>
            <TSatir>
              <TB>Plan</TB>
              <TB>Periyot</TB>
              <TB>Sıradaki</TB>
              <TB className="hidden md:table-cell">Sorumlu</TB>
            </TSatir>
          </TBaslik>
          <TGovde>
            {planlar.map(({ plan: p, ...x }) => (
              <TSatir key={p.id} className={p.aktif ? "" : "opacity-60"}>
                <TH>
                  <Link href={`${t}/ariza/bakim/${p.id}`} className="font-medium hover:underline">{p.ad}</Link>
                  <span className="block text-xs text-muted-foreground">{[x.ekipman, x.konum, x.kategori].filter(Boolean).join(" · ") || "—"}</span>
                </TH>
                <TH>Her {p.periyotAralik > 1 ? `${p.periyotAralik} ` : ""}{PERIYOT_BIRIMLERI[p.periyotBirim as keyof typeof PERIYOT_BIRIMLERI]?.toLocaleLowerCase("tr-TR")}</TH>
                <TH>
                  {p.aktif ? tarihYazi(p.sonrakiTarih) : <Rozet tur="gri">Durduruldu</Rozet>}
                  {x.acikIsEmri > 0 && (
                    <Link href={`${t}/ariza?tur=bakim`} className="block text-xs text-primary underline">{x.acikIsEmri} açık iş emri</Link>
                  )}
                </TH>
                <TH className="hidden md:table-cell">{x.atanan ?? "—"}</TH>
              </TSatir>
            ))}
          </TGovde>
        </Tablo>
      )}
    </>
  );
}
