import Link from "next/link";
import { Download, FileSpreadsheet, Tags, Upload } from "lucide-react";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { tanimlar, urunListesi } from "@/modules/stok/servis";
import {
  BosDurum,
  DugmeBaglanti,
  Girdi,
  Rozet,
  Sayfalama,
  SayfaBasligi,
  Secim,
  Tablo,
  TB,
  TBaslik,
  TGovde,
  TH,
  TSatir,
  Dugme,
} from "@/components/ui";
import { miktarYazi, tl } from "@/lib/para";

export const metadata = { title: "Ürünler" };

export default async function Urunler({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{ q?: string; kategori?: string; kritik?: string; sayfa?: string }>;
}) {
  const { firma } = await params;
  const s = await searchParams;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "stok");
  const { liste, t } = await kiraciOku(k, async (tx) => ({
    liste: await urunListesi(tx, { arama: s.q, kategoriId: s.kategori, kritik: s.kritik === "1", sayfa: Number(s.sayfa ?? 1) }),
    t: await tanimlar(tx),
  }));
  const taban = k.taban;
  const sorgu = new URLSearchParams({ ...(s.q ? { q: s.q } : {}), ...(s.kategori ? { kategori: s.kategori } : {}), ...(s.kritik ? { kritik: s.kritik } : {}) });
  const disa = (b: string) => `/api/disa-aktar/urunler?bicim=${b}&firma=${firma}&${sorgu}`;

  return (
    <>
      <SayfaBasligi baslik="Ürünler" aciklama={`${liste.toplam} ürün`}>
        {izinVar(k, "stok", "disa_aktar") && (
          <>
            <DugmeBaglanti href={disa("xlsx")} tur="cerceve" boyut="kucuk" prefetch={false}>
              <FileSpreadsheet /> Excel
            </DugmeBaglanti>
            <DugmeBaglanti href={disa("pdf")} tur="cerceve" boyut="kucuk" prefetch={false}>
              <Download /> PDF
            </DugmeBaglanti>
            <DugmeBaglanti href={`/api/pdf/etiket?firma=${firma}&${sorgu}`} tur="cerceve" boyut="kucuk" prefetch={false}>
              <Tags /> Etiket yazdır
            </DugmeBaglanti>
          </>
        )}
        {izinVar(k, "stok", "olustur") && !k.saltOkunur && (
          <>
            <DugmeBaglanti href={`${taban}/urunler/ice-aktar`} tur="cerceve" boyut="kucuk">
              <Upload /> İçe aktar
            </DugmeBaglanti>
            <DugmeBaglanti href={`${taban}/urunler/yeni`} boyut="kucuk">
              Yeni ürün
            </DugmeBaglanti>
          </>
        )}
      </SayfaBasligi>

      <form className="mb-4 flex flex-wrap gap-2">
        <Girdi name="q" defaultValue={s.q} placeholder="Ad, stok kodu veya barkod ara…" className="max-w-xs" />
        <Secim name="kategori" defaultValue={s.kategori ?? ""} className="max-w-48">
          <option value="">Tüm kategoriler</option>
          {t.kategoriler.map((c) => (
            <option key={c.id} value={c.id}>{c.ad}</option>
          ))}
        </Secim>
        <label className="flex items-center gap-2 px-2 text-sm">
          <input type="checkbox" name="kritik" value="1" defaultChecked={s.kritik === "1"} /> Yalnızca kritik
        </label>
        <Dugme type="submit" tur="ikincil">Filtrele</Dugme>
      </form>

      {liste.satirlar.length === 0 ? (
        <BosDurum baslik="Ürün bulunamadı" aciklama="Yeni ürün ekleyin veya Excel'den toplu aktarın.">
          {izinVar(k, "stok", "olustur") && <DugmeBaglanti href={`${taban}/urunler/yeni`}>Ürün ekle</DugmeBaglanti>}
        </BosDurum>
      ) : (
        <Tablo>
          <TBaslik>
            <TSatir>
              <TB>Ürün</TB>
              <TB className="hidden md:table-cell">Stok kodu</TB>
              <TB className="hidden lg:table-cell">Kategori</TB>
              <TB className="text-right">Stok</TB>
              <TB className="text-right">Satış fiyatı</TB>
            </TSatir>
          </TBaslik>
          <TGovde>
            {liste.satirlar.map((u) => {
              const kritik = Number(u.kritikStok) > 0 && Number(u.stok) < Number(u.kritikStok);
              return (
                <TSatir key={u.id}>
                  <TH>
                    <Link href={`${taban}/urunler/${u.id}`} className="font-medium hover:underline">
                      {u.ad}
                    </Link>
                    {u.barkod && <span className="block text-xs text-muted-foreground">{u.barkod}</span>}
                  </TH>
                  <TH className="hidden md:table-cell">{u.stokKodu}</TH>
                  <TH className="hidden lg:table-cell">{u.kategori ?? "—"}</TH>
                  <TH className="text-right tabular-nums">
                    {kritik ? <Rozet tur="tehlike">{miktarYazi(u.stok)} {u.birim}</Rozet> : `${miktarYazi(u.stok)} ${u.birim}`}
                  </TH>
                  <TH className="text-right tabular-nums">
                    {tl(u.satisFiyatiKurus)}
                    <span className="block text-xs text-muted-foreground">{u.kdvDahil ? "KDV dahil" : "+KDV"} %{u.kdvOrani}</span>
                  </TH>
                </TSatir>
              );
            })}
          </TGovde>
        </Tablo>
      )}
      <Sayfalama
        sayfa={liste.sayfa}
        toplam={liste.toplam}
        boyut={liste.boyut}
        href={(n) => `${taban}/urunler?${new URLSearchParams({ ...Object.fromEntries(sorgu), sayfa: String(n) })}`}
      />
    </>
  );
}
