import Link from "next/link";
import { asc, isNull } from "drizzle-orm";
import { urunler } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { stokHareketleriListesi, tanimlar } from "@/modules/stok/servis";
import { Kart, KartAdi, KartBaslik, KartIcerik, SayfaBasligi, Secim, Dugme, Tablo, TB, TBaslik, TGovde, TH, TSatir, DugmeBaglanti } from "@/components/ui";
import { miktarYazi } from "@/lib/para";
import { tarihSaatYazi } from "@/lib/tarih";
import { cn } from "@/lib/utils";
import { TransferFormu } from "./transfer-formu";
import { DepoFormu } from "./depo-formu";

export const metadata = { title: "Stok" };

const TIP: Record<string, string> = {
  giris: "Giriş", cikis: "Çıkış", sayim: "Sayım", fire: "Fire", transfer_giris: "Transfer +", transfer_cikis: "Transfer −",
  satis: "Satış", alis: "Alış", satis_iade: "Satış iade", alis_iade: "Alış iade",
};

export default async function Stok({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{ sekme?: string; depo?: string }>;
}) {
  const { firma } = await params;
  const s = await searchParams;
  const sekme = s.sekme ?? "hareketler";
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "stok");
  const v = await kiraciOku(k, async (tx) => ({
    t: await tanimlar(tx),
    hareketler: sekme === "hareketler" ? await stokHareketleriListesi(tx, { depoId: s.depo, limit: 300 }) : [],
    urunler:
      sekme === "transfer"
        ? await tx.select({ id: urunler.id, ad: urunler.ad, stokKodu: urunler.stokKodu }).from(urunler).where(isNull(urunler.deletedAt)).orderBy(asc(urunler.ad)).limit(2000)
        : [],
  }));
  const yaz = izinVar(k, "stok", "olustur") && !k.saltOkunur;
  const sekmeler = [
    ["hareketler", "Hareketler"],
    ["transfer", "Depolar arası transfer"],
    ["depolar", "Depolar"],
  ] as const;

  return (
    <>
      <SayfaBasligi baslik="Stok" aciklama="Tüm stok hareketleri değiştirilemez şekilde kayıt altındadır; stok miktarı hareketlerden hesaplanır.">
        {izinVar(k, "stok", "disa_aktar") && (
          <DugmeBaglanti href={`/api/disa-aktar/stok-hareketleri?bicim=xlsx&firma=${firma}`} tur="cerceve" boyut="kucuk" prefetch={false}>
            Excel
          </DugmeBaglanti>
        )}
      </SayfaBasligi>
      <div className="mb-6 flex gap-1 overflow-x-auto border-b">
        {sekmeler.map(([kod, ad]) => (
          <Link
            key={kod}
            href={`${k.taban}/stok?sekme=${kod}`}
            className={cn("whitespace-nowrap border-b-2 px-4 py-2 text-sm", sekme === kod ? "border-primary font-medium" : "border-transparent text-muted-foreground")}
          >
            {ad}
          </Link>
        ))}
      </div>

      {sekme === "hareketler" && (
        <>
          <form className="mb-4 flex gap-2">
            <input type="hidden" name="sekme" value="hareketler" />
            <Secim name="depo" defaultValue={s.depo ?? ""} className="max-w-60">
              <option value="">Tüm depolar</option>
              {v.t.depolar.map((d) => (
                <option key={d.id} value={d.id}>{d.ad}</option>
              ))}
            </Secim>
            <Dugme type="submit" tur="ikincil">Filtrele</Dugme>
          </form>
          <Tablo>
            <TBaslik>
              <TSatir>
                <TB>Tarih</TB>
                <TB>Ürün</TB>
                <TB>Tip</TB>
                <TB className="hidden md:table-cell">Depo</TB>
                <TB className="text-right">Miktar</TB>
              </TSatir>
            </TBaslik>
            <TGovde>
              {v.hareketler.map((h) => (
                <TSatir key={h.id}>
                  <TH className="whitespace-nowrap">{tarihSaatYazi(h.tarih)}</TH>
                  <TH>
                    <Link href={`${k.taban}/urunler/${h.urunId}`} className="hover:underline">{h.urun}</Link>
                  </TH>
                  <TH>{TIP[h.tip] ?? h.tip}</TH>
                  <TH className="hidden md:table-cell">{h.depo}</TH>
                  <TH className={cn("text-right tabular-nums", Number(h.miktar) < 0 ? "text-destructive" : "text-success")}>
                    {miktarYazi(h.miktar)}
                  </TH>
                </TSatir>
              ))}
            </TGovde>
          </Tablo>
        </>
      )}

      {sekme === "transfer" &&
        (yaz ? (
          <Kart className="max-w-3xl">
            <KartBaslik>
              <KartAdi>Depolar arası transfer</KartAdi>
            </KartBaslik>
            <KartIcerik>
              {v.t.depolar.length < 2 ? (
                <p className="text-sm text-muted-foreground">Transfer için en az iki depo gerekir. &quot;Depolar&quot; sekmesinden depo ekleyin (İşletme paketi).</p>
              ) : (
                <TransferFormu depolar={v.t.depolar.map((d) => ({ id: d.id, ad: d.ad }))} urunler={v.urunler} />
              )}
            </KartIcerik>
          </Kart>
        ) : (
          <p className="text-sm text-muted-foreground">Transfer yetkiniz yok.</p>
        ))}

      {sekme === "depolar" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Tablo>
            <TBaslik>
              <TSatir>
                <TB>Kod</TB>
                <TB>Depo</TB>
                <TB>Adres</TB>
              </TSatir>
            </TBaslik>
            <TGovde>
              {v.t.depolar.map((d) => (
                <TSatir key={d.id}>
                  <TH>{d.kod}</TH>
                  <TH>{d.ad} {d.varsayilan && <span className="text-xs text-muted-foreground">(varsayılan)</span>}</TH>
                  <TH className="text-muted-foreground">{d.adres}</TH>
                </TSatir>
              ))}
            </TGovde>
          </Tablo>
          {yaz && (
            <Kart>
              <KartBaslik>
                <KartAdi>Yeni depo</KartAdi>
              </KartBaslik>
              <KartIcerik>
                <DepoFormu limit={k.paket.depoLimiti} />
              </KartIcerik>
            </Kart>
          )}
        </div>
      )}
    </>
  );
}
