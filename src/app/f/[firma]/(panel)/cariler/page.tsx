import Link from "next/link";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { cariListesi } from "@/modules/cari/servis";
import { BosDurum, Dugme, DugmeBaglanti, Girdi, Rozet, Sayfalama, SayfaBasligi, Secim, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { tl } from "@/lib/para";

export const metadata = { title: "Cariler" };
const TIP = { musteri: "Müşteri", tedarikci: "Tedarikçi", her_ikisi: "Müşteri/Tedarikçi" } as const;

export default async function Cariler({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{ q?: string; tip?: string; sayfa?: string }>;
}) {
  const { firma } = await params;
  const s = await searchParams;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "cari");
  const l = await kiraciOku(k, (tx) => cariListesi(tx, { arama: s.q, tip: s.tip, sayfa: Number(s.sayfa ?? 1) }));
  const t = k.taban;
  const q = new URLSearchParams({ ...(s.q ? { q: s.q } : {}), ...(s.tip ? { tip: s.tip } : {}) });

  return (
    <>
      <SayfaBasligi baslik="Cariler" aciklama={`${l.toplam} kayıt`}>
        {izinVar(k, "raporlar") && (
          <DugmeBaglanti href={`${t}/cariler/yaslandirma`} tur="cerceve" boyut="kucuk">Yaşlandırma</DugmeBaglanti>
        )}
        {izinVar(k, "cari", "disa_aktar") && (
          <>
            <DugmeBaglanti href={`/api/disa-aktar/cariler?bicim=xlsx&firma=${firma}&${q}`} tur="cerceve" boyut="kucuk" prefetch={false}>Excel</DugmeBaglanti>
            <DugmeBaglanti href={`/api/disa-aktar/cariler?bicim=pdf&firma=${firma}&${q}`} tur="cerceve" boyut="kucuk" prefetch={false}>PDF</DugmeBaglanti>
          </>
        )}
        {izinVar(k, "cari", "olustur") && !k.saltOkunur && <DugmeBaglanti href={`${t}/cariler/yeni`} boyut="kucuk">Yeni cari</DugmeBaglanti>}
      </SayfaBasligi>
      <form className="mb-4 flex flex-wrap gap-2">
        <Girdi name="q" defaultValue={s.q} placeholder="Unvan, kod, vergi no, telefon…" className="max-w-xs" />
        <Secim name="tip" defaultValue={s.tip ?? ""} className="max-w-44">
          <option value="">Tümü</option>
          <option value="musteri">Müşteriler</option>
          <option value="tedarikci">Tedarikçiler</option>
        </Secim>
        <Dugme type="submit" tur="ikincil">Ara</Dugme>
      </form>
      {l.satirlar.length === 0 ? (
        <BosDurum baslik="Cari bulunamadı" aciklama="Müşteri ve tedarikçilerinizi ekleyin." />
      ) : (
        <Tablo>
          <TBaslik>
            <TSatir>
              <TB>Unvan</TB>
              <TB className="hidden md:table-cell">Tip</TB>
              <TB className="hidden lg:table-cell">Telefon</TB>
              <TB className="text-right">Bakiye</TB>
            </TSatir>
          </TBaslik>
          <TGovde>
            {l.satirlar.map((c) => {
              const riskAsimi = c.riskLimitiKurus !== null && c.bakiyeKurus > c.riskLimitiKurus;
              return (
                <TSatir key={c.id}>
                  <TH>
                    <Link href={`${t}/cariler/${c.id}`} className="font-medium hover:underline">{c.unvan}</Link>
                    <span className="block text-xs text-muted-foreground">{c.kod}</span>
                  </TH>
                  <TH className="hidden md:table-cell">{TIP[c.tip]}</TH>
                  <TH className="hidden lg:table-cell">{c.telefon}</TH>
                  <TH className="text-right tabular-nums">
                    <span className={c.bakiyeKurus > 0 ? "text-success" : c.bakiyeKurus < 0 ? "text-destructive" : ""}>{tl(Math.abs(c.bakiyeKurus))}</span>
                    <span className="block text-xs text-muted-foreground">
                      {c.bakiyeKurus > 0 ? "Alacaklıyız" : c.bakiyeKurus < 0 ? "Borçluyuz" : "—"}
                      {riskAsimi && <Rozet tur="tehlike" className="ml-1">Risk aşımı</Rozet>}
                    </span>
                  </TH>
                </TSatir>
              );
            })}
          </TGovde>
        </Tablo>
      )}
      <Sayfalama sayfa={l.sayfa} toplam={l.toplam} boyut={l.boyut} href={(n) => `${t}/cariler?${new URLSearchParams({ ...Object.fromEntries(q), sayfa: String(n) })}`} />
    </>
  );
}
