import { notFound } from "next/navigation";
import { Tags, Store } from "lucide-react";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { stokBakiyeleri, stokHareketleriListesi, tanimlar, urunGetir } from "@/modules/stok/servis";
import {
  DugmeBaglanti,
  Kart,
  KartAdi,
  KartBaslik,
  KartIcerik,
  SayfaBasligi,
  Tablo,
  TB,
  TBaslik,
  TGovde,
  TH,
  TSatir,
} from "@/components/ui";
import { OnayliIslem } from "@/components/istemci";
import { miktarYazi, tutarYazi } from "@/lib/para";
import { tarihSaatYazi } from "@/lib/tarih";
import { UrunFormu } from "../urun-formu";
import { StokHareketFormu } from "./stok-hareket-formu";
import { urunSilEylemi } from "../eylemler";

const TIP_ADLARI: Record<string, string> = {
  giris: "Giriş",
  cikis: "Çıkış",
  sayim: "Sayım farkı",
  fire: "Fire",
  transfer_giris: "Transfer (giriş)",
  transfer_cikis: "Transfer (çıkış)",
  satis: "Satış",
  alis: "Alış",
  satis_iade: "Satış iadesi",
  alis_iade: "Alış iadesi",
};

export default async function UrunDetay({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "stok");
  const v = await kiraciOku(k, async (tx) => {
    const u = await urunGetir(tx, id);
    if (!u) return null;
    return { u, t: await tanimlar(tx), bakiyeler: await stokBakiyeleri(tx, id), hareketler: await stokHareketleriListesi(tx, { urunId: id, limit: 50 }) };
  });
  if (!v) notFound();
  const { u, t, bakiyeler, hareketler } = v;
  const toplam = bakiyeler.reduce((a, b) => a + Number(b.miktar), 0);
  const duzenler = izinVar(k, "stok", "duzenle") && !k.saltOkunur;

  return (
    <>
      <SayfaBasligi baslik={u.urun.ad} aciklama={`${u.urun.stokKodu} · Toplam stok: ${miktarYazi(toplam)} ${u.birim}`}>
        <DugmeBaglanti href={`/api/pdf/etiket?firma=${firma}&id=${id}&adet=12`} tur="cerceve" boyut="kucuk" prefetch={false}>
          <Tags /> Etiket
        </DugmeBaglanti>
        {duzenler && (
          <DugmeBaglanti href={`${k.taban}/urunler/${id}/pazaryeri`} tur="cerceve" boyut="kucuk">
            <Store /> Pazaryerinde yayınla
          </DugmeBaglanti>
        )}
        {izinVar(k, "stok", "sil") && !k.saltOkunur && (
          <OnayliIslem eylem={urunSilEylemi} onayMetni="Ürün silinsin mi? (Geçmiş hareketler korunur)" tur="tehlike" gizliAlanlar={{ id, taban: k.taban }}>
            Sil
          </OnayliIslem>
        )}
      </SayfaBasligi>

      <div className="grid gap-6 xl:grid-cols-3">
        <Kart className="p-5 xl:col-span-2">
          <UrunFormu
            taban={k.taban}
            saltOkunur={!duzenler}
            birimler={t.birimler}
            kdvOranlari={t.kdvOranlari}
            kategoriler={t.kategoriler}
            varsayilan={{
              id: u.urun.id,
              ad: u.urun.ad,
              stokKodu: u.urun.stokKodu,
              raf:u.urun.raf??"",varyant:u.urun.varyant??"",
              barkod: u.urun.barkod ?? "",
              kategoriId: u.urun.kategoriId ?? "",
              birimId: u.urun.birimId,
              kdvOraniId: u.urun.kdvOraniId,
              alisFiyati: tutarYazi(u.urun.alisFiyatiKurus),
              satisFiyati: tutarYazi(u.urun.satisFiyatiKurus),
              kdvDahil: u.urun.kdvDahil,
              kritikStok: String(Number(u.urun.kritikStok)).replace(".", ","),
              gorselUrl: u.urun.gorselUrl ?? "",
              aciklama: u.urun.aciklama ?? "",
            }}
          />
        </Kart>
        <div className="space-y-6">
          <Kart>
            <KartBaslik>
              <KartAdi>Depo bazında stok</KartAdi>
            </KartBaslik>
            <KartIcerik>
              <ul className="divide-y text-sm">
                {bakiyeler.map((b) => (
                  <li key={b.depoId} className="flex justify-between py-2">
                    <span>{b.depo}</span>
                    <span className="font-medium tabular-nums">{miktarYazi(b.miktar)} {u.birim}</span>
                  </li>
                ))}
              </ul>
            </KartIcerik>
          </Kart>
          {izinVar(k, "stok", "olustur") && !k.saltOkunur && (
            <Kart>
              <KartBaslik>
                <KartAdi>Stok hareketi ekle</KartAdi>
              </KartBaslik>
              <KartIcerik>
                <StokHareketFormu urunId={id} depolar={t.depolar.map((d) => ({ id: d.id, ad: d.ad }))} />
              </KartIcerik>
            </Kart>
          )}
        </div>
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">Son hareketler</h2>
      <Tablo>
        <TBaslik>
          <TSatir>
            <TB>Tarih</TB>
            <TB>Tip</TB>
            <TB>Depo</TB>
            <TB className="text-right">Miktar</TB>
            <TB className="hidden md:table-cell">Açıklama</TB>
          </TSatir>
        </TBaslik>
        <TGovde>
          {hareketler.map((h) => (
            <TSatir key={h.id}>
              <TH className="whitespace-nowrap">{tarihSaatYazi(h.tarih)}</TH>
              <TH>{TIP_ADLARI[h.tip] ?? h.tip}</TH>
              <TH>{h.depo}</TH>
              <TH className={`text-right tabular-nums ${Number(h.miktar) < 0 ? "text-destructive" : "text-success"}`}>
                {Number(h.miktar) > 0 ? "+" : ""}
                {miktarYazi(h.miktar)}
              </TH>
              <TH className="hidden md:table-cell text-muted-foreground">{h.aciklama}</TH>
            </TSatir>
          ))}
          {hareketler.length === 0 && (
            <TSatir>
              <TH colSpan={5} className="text-center text-muted-foreground">Henüz hareket yok</TH>
            </TSatir>
          )}
        </TGovde>
      </Tablo>
    </>
  );
}
