import Link from "next/link";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { belgeListesi } from "@/modules/satis/servis";
import { BELGE_DURUMLARI, BELGE_TURLERI } from "@/modules/satis/sema";
import { BosDurum, Dugme, DugmeBaglanti, Girdi, Rozet, Sayfalama, SayfaBasligi, Secim, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { tl } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";
import { cn } from "@/lib/utils";

const DURUM_RENK = { taslak: "gri", onaylandi: "basari", donusturuldu: "varsayilan", iptal: "tehlike" } as const;

export async function BelgeListesiSayfasi({
  firma,
  yon,
  s,
}: {
  firma: string;
  yon: "satis" | "alis";
  s: { tur?: string; durum?: string; q?: string; sayfa?: string };
}) {
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "satis");
  const tur = (["teklif", "siparis", "irsaliye", "fatura"].includes(s.tur ?? "") ? s.tur : "fatura") as "teklif" | "siparis" | "irsaliye" | "fatura";
  const l = await kiraciOku(k, (tx) => belgeListesi(tx, { yon, tur, durum: s.durum, arama: s.q, sayfa: Number(s.sayfa ?? 1) }));
  const t = k.taban;
  const q = new URLSearchParams({ tur, ...(s.durum ? { durum: s.durum } : {}), ...(s.q ? { q: s.q } : {}) });

  return (
    <>
      <SayfaBasligi baslik={yon === "satis" ? "Satış belgeleri" : "Alış belgeleri"} aciklama="Teklif → Sipariş → İrsaliye → Fatura">
        {izinVar(k, "satis", "disa_aktar") && (
          <>
            <DugmeBaglanti href={`/api/disa-aktar/belgeler?bicim=xlsx&firma=${firma}&yon=${yon}&${q}`} tur="cerceve" boyut="kucuk" prefetch={false}>Excel</DugmeBaglanti>
            <DugmeBaglanti href={`/api/disa-aktar/belgeler?bicim=pdf&firma=${firma}&yon=${yon}&${q}`} tur="cerceve" boyut="kucuk" prefetch={false}>PDF</DugmeBaglanti>
          </>
        )}
        {izinVar(k, "satis", "olustur") && !k.saltOkunur && (
          <DugmeBaglanti href={`${t}/belgeler/yeni?yon=${yon}&tur=${tur}`} boyut="kucuk">
            Yeni {BELGE_TURLERI[tur].toLocaleLowerCase("tr-TR")}
          </DugmeBaglanti>
        )}
      </SayfaBasligi>
      <div className="mb-4 flex gap-1 overflow-x-auto border-b">
        {(Object.keys(BELGE_TURLERI) as (keyof typeof BELGE_TURLERI)[]).map((tt) => (
          <Link
            key={tt}
            href={`${t}/belgeler/${yon}?tur=${tt}`}
            className={cn("whitespace-nowrap border-b-2 px-4 py-2 text-sm", tur === tt ? "border-primary font-medium" : "border-transparent text-muted-foreground")}
          >
            {BELGE_TURLERI[tt]}
          </Link>
        ))}
      </div>
      <form className="mb-4 flex flex-wrap gap-2">
        <input type="hidden" name="tur" value={tur} />
        <Girdi name="q" defaultValue={s.q} placeholder="Belge no veya cari…" className="max-w-xs" />
        <Secim name="durum" defaultValue={s.durum ?? ""} className="max-w-40">
          <option value="">Tüm durumlar</option>
          {Object.entries(BELGE_DURUMLARI).map(([d, ad]) => <option key={d} value={d}>{ad}</option>)}
        </Secim>
        <Dugme type="submit" tur="ikincil">Filtrele</Dugme>
      </form>
      {l.satirlar.length === 0 ? (
        <BosDurum baslik="Belge yok" />
      ) : (
        <Tablo>
          <TBaslik>
            <TSatir>
              <TB>Belge no</TB>
              <TB>Cari</TB>
              <TB className="hidden md:table-cell">Tarih</TB>
              <TB className="hidden md:table-cell">Durum</TB>
              <TB className="text-right">Tutar</TB>
            </TSatir>
          </TBaslik>
          <TGovde>
            {l.satirlar.map((b) => (
              <TSatir key={b.id}>
                <TH>
                  <Link href={`${t}/belgeler/${b.id}`} className="font-medium hover:underline">{b.belgeNo}</Link>
                  {b.posSatisi && <Rozet tur="gri" className="ml-2">POS</Rozet>}
                </TH>
                <TH>{b.cari ?? "—"}</TH>
                <TH className="hidden md:table-cell">{tarihYazi(b.tarih)}</TH>
                <TH className="hidden md:table-cell"><Rozet tur={DURUM_RENK[b.durum]}>{BELGE_DURUMLARI[b.durum]}</Rozet></TH>
                <TH className="text-right tabular-nums">{tl(b.genelToplamKurus)}</TH>
              </TSatir>
            ))}
          </TGovde>
        </Tablo>
      )}
      <Sayfalama sayfa={l.sayfa} toplam={l.toplam} boyut={l.boyut} href={(n) => `${t}/belgeler/${yon}?${new URLSearchParams({ ...Object.fromEntries(q), sayfa: String(n) })}`} />
    </>
  );
}
