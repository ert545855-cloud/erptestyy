import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { gunSonu } from "@/modules/kasa/servis";
import { Dugme, Girdi, Kart, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir, Uyari } from "@/components/ui";
import { tutarYazi } from "@/lib/para";
import { bugunIso, isoTarih, tarihYazi } from "@/lib/tarih";

export const metadata = { title: "Gün sonu" };

const KAYNAK: Record<string, string> = {
  manuel: "Manuel", tahsilat: "Tahsilat", odeme: "Ödeme", pos: "Hızlı satış", transfer: "Virman", acilis: "Açılış", iptal: "İptal",
};

export default async function GunSonu({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ tarih?: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "kasa");
  const { tarih: girdi } = await searchParams;
  let tarih = bugunIso();
  let hata: string | null = null;
  try {
    if (girdi) tarih = isoTarih(girdi);
  } catch (e) {
    hata = (e as Error).message;
  }
  const r = await kiraciOku(k, (tx) => gunSonu(tx, tarih));
  const top = r.hesaplar.reduce((a, h) => ({ d: a.d + h.devir, g: a.g + h.giris, c: a.c + h.cikis, k: a.k + h.kapanis }), { d: 0, g: 0, c: 0, k: 0 });
  return (
    <>
      <SayfaBasligi baslik="Gün sonu raporu" aciklama={tarihYazi(tarih)}>
        <form className="flex gap-2">
          <Girdi name="tarih" defaultValue={tarihYazi(tarih)} className="w-36" />
          <Dugme type="submit" tur="ikincil">Göster</Dugme>
        </form>
      </SayfaBasligi>
      {hata && <Uyari tur="hata" className="mb-4">{hata}</Uyari>}
      <Tablo>
        <TBaslik>
          <TSatir>
            <TB>Hesap</TB>
            <TB className="text-right">Devir</TB>
            <TB className="text-right">Giriş</TB>
            <TB className="text-right">Çıkış</TB>
            <TB className="text-right">Kapanış</TB>
          </TSatir>
        </TBaslik>
        <TGovde>
          {r.hesaplar.map((h) => (
            <TSatir key={h.hesapId}>
              <TH>{h.ad}</TH>
              <TH className="text-right tabular-nums">{tutarYazi(h.devir)}</TH>
              <TH className="text-right tabular-nums text-success">{tutarYazi(h.giris)}</TH>
              <TH className="text-right tabular-nums text-destructive">{tutarYazi(h.cikis)}</TH>
              <TH className="text-right font-medium tabular-nums">{tutarYazi(h.kapanis)}</TH>
            </TSatir>
          ))}
          <TSatir className="bg-muted/50 font-semibold">
            <TH>Toplam</TH>
            <TH className="text-right tabular-nums">{tutarYazi(top.d)}</TH>
            <TH className="text-right tabular-nums">{tutarYazi(top.g)}</TH>
            <TH className="text-right tabular-nums">{tutarYazi(top.c)}</TH>
            <TH className="text-right tabular-nums">{tutarYazi(top.k)}</TH>
          </TSatir>
        </TGovde>
      </Tablo>
      <Kart className="mt-6 max-w-md p-5">
        <h2 className="mb-3 font-semibold">İşlem türüne göre</h2>
        <ul className="divide-y text-sm">
          {r.dokum.map((d) => (
            <li key={d.kaynakTip} className="flex justify-between py-2">
              <span>{KAYNAK[d.kaynakTip] ?? d.kaynakTip} ({d.adet})</span>
              <span className="tabular-nums">{tutarYazi(d.toplam)} ₺</span>
            </li>
          ))}
          {r.dokum.length === 0 && <li className="py-2 text-muted-foreground">Bu tarihte hareket yok.</li>}
        </ul>
      </Kart>
    </>
  );
}
