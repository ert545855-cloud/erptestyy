import Link from "next/link";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { yaslandirma } from "@/modules/cari/servis";
import { DugmeBaglanti, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { tutarYazi } from "@/lib/para";

export const metadata = { title: "Alacak yaşlandırma" };

export default async function Yaslandirma({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "cari");
  const l = await kiraciOku(k, (tx) => yaslandirma(tx));
  const top = l.reduce(
    (a, r) => ({ vg: a.vg + r.vadesiGelmemis, a: a.a + r.g0_30, b: a.b + r.g31_60, c: a.c + r.g61_90, d: a.d + r.g90_ustu, t: a.t + r.toplam }),
    { vg: 0, a: 0, b: 0, c: 0, d: 0, t: 0 },
  );
  return (
    <>
      <SayfaBasligi baslik="Alacak yaşlandırma" aciklama="Açık müşteri bakiyelerinin vadeye göre dağılımı (FIFO)">
        {izinVar(k, "cari", "disa_aktar") && (
          <>
            <DugmeBaglanti href={`/api/disa-aktar/yaslandirma?bicim=xlsx&firma=${firma}`} tur="cerceve" boyut="kucuk" prefetch={false}>Excel</DugmeBaglanti>
            <DugmeBaglanti href={`/api/disa-aktar/yaslandirma?bicim=pdf&firma=${firma}`} tur="cerceve" boyut="kucuk" prefetch={false}>PDF</DugmeBaglanti>
          </>
        )}
      </SayfaBasligi>
      <Tablo>
        <TBaslik>
          <TSatir>
            <TB>Cari</TB>
            <TB className="text-right">Vadesi gelmemiş</TB>
            <TB className="text-right">0–30</TB>
            <TB className="text-right">31–60</TB>
            <TB className="text-right">61–90</TB>
            <TB className="text-right">90+</TB>
            <TB className="text-right">Toplam</TB>
          </TSatir>
        </TBaslik>
        <TGovde>
          {l.map((r) => (
            <TSatir key={r.cariId}>
              <TH><Link href={`${k.taban}/cariler/${r.cariId}`} className="hover:underline">{r.unvan}</Link></TH>
              <TH className="text-right tabular-nums">{tutarYazi(r.vadesiGelmemis)}</TH>
              <TH className="text-right tabular-nums">{tutarYazi(r.g0_30)}</TH>
              <TH className="text-right tabular-nums">{tutarYazi(r.g31_60)}</TH>
              <TH className="text-right tabular-nums text-warning">{tutarYazi(r.g61_90)}</TH>
              <TH className="text-right tabular-nums text-destructive">{tutarYazi(r.g90_ustu)}</TH>
              <TH className="text-right font-medium tabular-nums">{tutarYazi(r.toplam)}</TH>
            </TSatir>
          ))}
          <TSatir className="bg-muted/50 font-semibold">
            <TH>Toplam</TH>
            <TH className="text-right tabular-nums">{tutarYazi(top.vg)}</TH>
            <TH className="text-right tabular-nums">{tutarYazi(top.a)}</TH>
            <TH className="text-right tabular-nums">{tutarYazi(top.b)}</TH>
            <TH className="text-right tabular-nums">{tutarYazi(top.c)}</TH>
            <TH className="text-right tabular-nums">{tutarYazi(top.d)}</TH>
            <TH className="text-right tabular-nums">{tutarYazi(top.t)}</TH>
          </TSatir>
        </TGovde>
      </Tablo>
    </>
  );
}
