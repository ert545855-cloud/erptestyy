import Link from "next/link";
import { and, isNull, sql } from "drizzle-orm";
import { cariler } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { netKar, nakitAkisi, stokTahmini } from "@/modules/analiz/servis";
import { Girdi, Dugme, Istatistik, Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, Rozet, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir, Uyari } from "@/components/ui";
import { NakitGrafigi } from "@/components/nakit-grafigi";
import { tl } from "@/lib/para";
import { bugunIso, gunEkle, isoTarih, tarihYazi } from "@/lib/tarih";
import { cn } from "@/lib/utils";
import { SatinAlmaTablosu } from "./satin-alma";

export const metadata = { title: "Analiz" };

const SEKMELER = [
  ["stok", "Stok tahmini"],
  ["nakit", "Nakit akışı"],
  ["kar", "Kanal kârlılığı"],
] as const;

const KALEM_ADI = { alacak: "Alacak", borc: "Borç", cek_alinan: "Alınan çek", cek_verilen: "Verilen çek", hakedis: "Pazaryeri hakedişi" } as const;

export default async function Analiz({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{ s?: string; gun?: string; hedef?: string; bas?: string; bit?: string }>;
}) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "raporlar");
  const q = await searchParams;
  const sekme = SEKMELER.some(([a]) => a === q.s) ? q.s! : "stok";
  const sinir = (v: string | undefined, d: number, en: number, cok: number) => Math.min(cok, Math.max(en, Number(v) || d));
  const gun = sinir(q.gun, sekme === "nakit" ? 90 : 30, 7, 365);
  const hedef = sinir(q.hedef, 30, 7, 180);
  const bugun = bugunIso();
  let bas = gunEkle(bugun, -29);
  let bit = bugun;
  try {
    if (q.bas) bas = isoTarih(q.bas);
    if (q.bit) bit = isoTarih(q.bit);
  } catch {
    /* geçersiz tarih: varsayılan aralık */
  }

  const v = await kiraciOku(k, async (tx) => ({
    stok: sekme === "stok" ? await stokTahmini(tx, { gun, hedefGun: hedef }) : null,
    tedarikciler:
      sekme === "stok"
        ? await tx
            .select({ id: cariler.id, unvan: cariler.unvan })
            .from(cariler)
            .where(and(isNull(cariler.deletedAt), sql`${cariler.tip} in ('tedarikci','her_ikisi')`))
            .orderBy(cariler.unvan)
        : [],
    nakit: sekme === "nakit" ? await nakitAkisi(tx, gun) : null,
    kar: sekme === "kar" ? await netKar(tx, { baslangic: bas, bitis: bit }) : null,
  }));
  const siparisVerebilir = izinVar(k, "satis", "olustur");

  return (
    <>
      <SayfaBasligi baslik="Analiz" aciklama="Verinizden çıkarılan tahminler: neyin ne zaman biteceği, kasanın nereye gittiği ve hangi kanalın gerçekten kâr ettirdiği." />
      <div className="mb-4 flex gap-1 overflow-x-auto border-b">
        <Link className="whitespace-nowrap px-4 py-2 text-sm text-primary" href={k.taban+"/analiz/kampanya"}>Kampanya simülatörü</Link>
        {SEKMELER.map(([kod, ad]) => (
          <Link
            key={kod}
            href={`${k.taban}/analiz?s=${kod}`}
            className={cn("whitespace-nowrap border-b-2 px-4 py-2 text-sm", sekme === kod ? "border-primary font-medium" : "border-transparent text-muted-foreground")}
          >
            {ad}
          </Link>
        ))}
      </div>

      {v.stok && (
        <div className="space-y-4">
          <form className="flex flex-wrap items-end gap-3 text-sm">
            <input type="hidden" name="s" value="stok" />
            <label className="space-y-1">
              <span className="block text-xs text-muted-foreground">Satış hızı için son</span>
              <select name="gun" defaultValue={gun} className="h-9 rounded-md border bg-background px-2">
                {[14, 30, 60, 90].map((g) => (
                  <option key={g} value={g}>
                    {g} gün
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-muted-foreground">Sipariş kaç gün yetsin</span>
              <select name="hedef" defaultValue={hedef} className="h-9 rounded-md border bg-background px-2">
                {[15, 30, 45, 60, 90].map((g) => (
                  <option key={g} value={g}>
                    {g} gün
                  </option>
                ))}
              </select>
            </label>
            <Dugme type="submit" tur="cerceve" boyut="kucuk">
              Hesapla
            </Dugme>
          </form>
          <div className="grid grid-cols-3 gap-3">
            <Istatistik etiket="Tükenen" deger={String(v.stok.filter((s) => s.durum === "tukendi").length)} alt="Stoğu sıfır, satışı süren ürün" />
            <Istatistik etiket="7 gün içinde bitecek" deger={String(v.stok.filter((s) => s.durum === "kritik").length)} alt="ya da kritik seviyenin altında" />
            <Istatistik etiket={`${hedef} gün içinde bitecek`} deger={String(v.stok.filter((s) => s.durum === "yakin").length)} />
          </div>
          {siparisVerebilir ? (
            <SatinAlmaTablosu satirlar={v.stok} tedarikciler={v.tedarikciler} />
          ) : (
            <Uyari>Taslak alış siparişi oluşturma yetkiniz yok; tabloyu yalnız görüntüleyebilirsiniz.</Uyari>
          )}
          <p className="text-xs text-muted-foreground">
            Hız = son {gun} gündeki satış ÷ {gun}. Öneri = {hedef} günlük satış − mevcut stok (kritik seviyenin altındaki ürünlerde en az kritik seviyenin iki katına tamamlar). Tedarikçi, ürünün son alış belgesinden gelir.
          </p>
        </div>
      )}

      {v.nakit && (
        <div className="space-y-4">
          <form className="flex items-end gap-3 text-sm">
            <input type="hidden" name="s" value="nakit" />
            <label className="space-y-1">
              <span className="block text-xs text-muted-foreground">Dönem</span>
              <select name="gun" defaultValue={gun} className="h-9 rounded-md border bg-background px-2">
                {[30, 60, 90, 180].map((g) => (
                  <option key={g} value={g}>
                    {g} gün
                  </option>
                ))}
              </select>
            </label>
            <Dugme type="submit" tur="cerceve" boyut="kucuk">
              Göster
            </Dugme>
          </form>
          {v.nakit.ilkEksi && (
            <Uyari tur="hata">
              Bu tahmine göre kasa/banka toplamı <b>{tarihYazi(v.nakit.ilkEksi)}</b> tarihinde eksiye düşüyor. En düşük nokta {tarihYazi(v.nakit.enDusuk.tarih)}: {tl(v.nakit.enDusuk.bakiye)}.
            </Uyari>
          )}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Istatistik etiket="Bugünkü kasa + banka" deger={tl(v.nakit.acilisKurus)} />
            <Istatistik etiket="Beklenen tahsilat" deger={tl(v.nakit.ozet.alacak + v.nakit.ozet.hakedis)} alt={v.nakit.ozet.hakedis ? `${tl(v.nakit.ozet.hakedis)} pazaryeri hakedişi` : undefined} />
            <Istatistik etiket="Ödenecek" deger={tl(v.nakit.ozet.borc)} alt={v.nakit.gecikmisBorc ? `${tl(v.nakit.gecikmisBorc)} vadesi geçmiş (bugüne yazıldı)` : undefined} />
            <Istatistik etiket={`${gun} gün sonra`} deger={tl(v.nakit.kapanisKurus)} />
          </div>
          <Kart>
            <KartBaslik>
              <KartAdi>Tahmini bakiye</KartAdi>
              <KartAciklama>Vadesi geçmiş {tl(v.nakit.gecikmisAlacak)} alacak, tahsil edileceği belli olmadığı için tahmine katılmadı.</KartAciklama>
            </KartBaslik>
            <KartIcerik>
              <NakitGrafigi gunler={v.nakit.gunler} />
            </KartIcerik>
          </Kart>
          <Tablo>
            <TBaslik>
              <TSatir>
                <TB>Tarih</TB>
                <TB>Tür</TB>
                <TB>Açıklama</TB>
                <TB className="text-right">Tutar</TB>
              </TSatir>
            </TBaslik>
            <TGovde>
              {v.nakit.kalemler.slice(0, 100).map((x, i) => (
                <TSatir key={i}>
                  <TH className="whitespace-nowrap">{tarihYazi(x.tarih)}</TH>
                  <TH>
                    <Rozet tur={x.tutar >= 0 ? "basari" : "tehlike"}>{KALEM_ADI[x.tur]}</Rozet>
                  </TH>
                  <TH>{x.aciklama}</TH>
                  <TH className={cn("text-right tabular-nums", x.tutar < 0 && "text-destructive")}>{tl(x.tutar)}</TH>
                </TSatir>
              ))}
              {v.nakit.kalemler.length === 0 && (
                <TSatir>
                  <TH colSpan={4} className="py-8 text-center text-muted-foreground">
                    Bu dönemde vadesi gelen alacak, borç, çek ya da hakediş yok.
                  </TH>
                </TSatir>
              )}
            </TGovde>
          </Tablo>
          <p className="text-xs text-muted-foreground">
            Alacak ve borçlar cari hareketlerin vade tarihinden (ödemeler en eski faturayı kapatır), çekler portföydeki çeklerin vadesinden, pazaryeri hakedişleri kanalın bildirdiği ödeme tarihinden ya da mağaza ayarındaki hakediş gününden gelir.
          </p>
        </div>
      )}

      {v.kar && (
        <div className="space-y-4">
          <form className="flex flex-wrap items-end gap-3 text-sm">
            <input type="hidden" name="s" value="kar" />
            <label className="space-y-1">
              <span className="block text-xs text-muted-foreground">Başlangıç</span>
              <Girdi name="bas" defaultValue={tarihYazi(bas)} className="h-9 w-32" />
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-muted-foreground">Bitiş</span>
              <Girdi name="bit" defaultValue={tarihYazi(bit)} className="h-9 w-32" />
            </label>
            <Dugme type="submit" tur="cerceve" boyut="kucuk">
              Göster
            </Dugme>
          </form>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Istatistik etiket="Net satış (KDV hariç)" deger={tl(v.kar.toplam.gelirKurus)} alt={`${v.kar.toplam.siparis} sipariş`} />
            <Istatistik etiket="Ürün maliyeti" deger={tl(v.kar.toplam.maliyetKurus)} />
            <Istatistik etiket="Kanal kesintileri" deger={tl(v.kar.toplam.kesintiKurus)} alt="komisyon + kargo + hizmet (KDV hariç)" />
            <Istatistik etiket="Net kâr" deger={tl(v.kar.toplam.netKurus)} alt={`Marj %${v.kar.toplam.marj.toLocaleString("tr-TR")}`} />
          </div>
          {v.kar.detaylar.length>0 && <section className="rounded-xl border p-4"><h2 className="font-bold">Son 100 pazaryeri siparişinin kârı</h2>{v.kar.detaylar.map(r=><details key={r.id} className="border-b py-2">
            <summary className="cursor-pointer">{r.magaza} · {r.no} · {tl(r.gelir-r.maliyet-r.komisyon-r.kargo-r.hizmet)}</summary>
            <p>İndirim sonrası net satış {tl(r.gelir)} · Ürün maliyeti {tl(r.maliyet)} · Komisyon {tl(r.komisyon)} · Kargo {tl(r.kargo)} · Hizmet {tl(r.hizmet)}</p>
            <p>{r.gercek?"Kesintiler kanal ekstresinden":"Kesintiler tahmini"}{r.eksik?" · Ürün maliyeti eksik":""}</p>
          </details>)}</section>}
          {v.kar.kanallar.some((x) => x.tahminiSiparis > 0 && x.komisyonKurus === 0) && (
            <Uyari tur="uyari">
              Bazı kanallarda komisyon ve kargo kesintisi girilmemiş; net kâr olduğundan yüksek görünür. Kanal sayfasındaki &quot;Kârlılık ayarları&quot;ndan ortalama komisyon ve kargo tutarını girin.
            </Uyari>
          )}
          {v.kar.kanallar.some((x) => x.maliyetsizSatir > 0) && (
            <Uyari tur="uyari">Bazı ürünlerin alış fiyatı girilmemiş; bu satırlarda maliyet sıfır sayıldı ve kâr olduğundan yüksek görünür.</Uyari>
          )}
          <Tablo>
            <TBaslik>
              <TSatir>
                <TB>Kanal</TB>
                <TB className="text-right">Sipariş</TB>
                <TB className="text-right">Net satış</TB>
                <TB className="text-right">Maliyet</TB>
                <TB className="text-right">Komisyon</TB>
                <TB className="text-right">Kargo + hizmet</TB>
                <TB className="text-right">Net kâr</TB>
                <TB className="text-right">Marj</TB>
              </TSatir>
            </TBaslik>
            <TGovde>
              {v.kar.kanallar.map((x) => (
                <TSatir key={x.magazaId}>
                  <TH>
                    <Link href={`${k.taban}/eklentiler/kanal/${x.platform}`} className="font-medium hover:underline">
                      {x.magaza}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {x.tahminiSiparis === x.siparis ? "Kesintiler tahmini" : x.tahminiSiparis ? `${x.siparis - x.tahminiSiparis} siparişte gerçek kesinti` : "Gerçek kesintiler"}
                      {x.iade ? ` · ${x.iade} iptal/iade` : ""}
                    </div>
                  </TH>
                  <TH className="text-right tabular-nums">{x.siparis}</TH>
                  <TH className="text-right tabular-nums">{tl(x.gelirKurus)}</TH>
                  <TH className="text-right tabular-nums">{tl(x.maliyetKurus)}</TH>
                  <TH className="text-right tabular-nums">{tl(x.komisyonKurus)}</TH>
                  <TH className="text-right tabular-nums">{tl(x.kargoKurus + x.hizmetKurus)}</TH>
                  <TH className={cn("text-right font-medium tabular-nums", x.netKurus < 0 && "text-destructive")}>{tl(x.netKurus)}</TH>
                  <TH className="text-right tabular-nums">%{x.marj.toLocaleString("tr-TR")}</TH>
                </TSatir>
              ))}
              {v.kar.kanallar.length === 0 && (
                <TSatir>
                  <TH colSpan={8} className="py-8 text-center text-muted-foreground">
                    Bu dönemde pazaryeri ya da web siparişi yok. Kanalları E-ticaret sayfasından bağlayın.
                  </TH>
                </TSatir>
              )}
            </TGovde>
          </Tablo>
          <div className="grid gap-4 lg:grid-cols-2">
            {(
              [
                ["En kârlı ürünler", v.kar.enKarli],
                ["Zarar ettiren ürünler", v.kar.zararEden],
              ] as const
            ).map(([baslik, liste]) => (
              <Kart key={baslik}>
                <KartBaslik>
                  <KartAdi>{baslik}</KartAdi>
                </KartBaslik>
                <KartIcerik className="space-y-2">
                  {liste.map((u) => (
                    <div key={u.urunId} className="flex items-center justify-between gap-3 text-sm">
                      <Link href={`${k.taban}/urunler/${u.urunId}`} className="min-w-0 truncate hover:underline">
                        {u.ad}
                      </Link>
                      <span className={cn("shrink-0 tabular-nums", u.netKurus < 0 && "text-destructive")}>
                        {tl(u.netKurus)} <span className="text-xs text-muted-foreground">%{u.marj.toLocaleString("tr-TR")}</span>
                      </span>
                    </div>
                  ))}
                  {liste.length === 0 && <p className="text-sm text-muted-foreground">Kayıt yok.</p>}
                </KartIcerik>
              </Kart>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Tutarlar KDV hariçtir. Komisyon, kargo ve hizmet bedeli kanal bildirdiyse gerçek (Trendyol cari hesap ekstresi), bildirmediyse kanal sayfasındaki kesinti ayarlarından tahmin edilir. İptal ve iadede gelir sıfırlanır, kargo kaybı kalır.
          </p>
        </div>
      )}
    </>
  );
}
