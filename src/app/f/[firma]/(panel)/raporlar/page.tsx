import Link from "next/link";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { karZararRaporu, satisRaporu, stokDegeriRaporu } from "@/modules/raporlar/servis";
import { kdvOzeti } from "@/modules/raporlar/ay-sonu";
import { Download } from "lucide-react";
import { Dugme, DugmeBaglanti, Girdi, Istatistik, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir, Uyari } from "@/components/ui";
import { miktarYazi, tl, tutarYazi } from "@/lib/para";
import { bugunIso, isoTarih, tarihYazi } from "@/lib/tarih";
import { cn } from "@/lib/utils";

export const metadata = { title: "Raporlar" };

export default async function Raporlar({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{ rapor?: string; bas?: string; bit?: string; grup?: string; ay?: string }>;
}) {
  const { firma } = await params;
  const s = await searchParams;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "raporlar");
  const rapor = s.rapor ?? "satis";
  const bugun = bugunIso();
  let bas = `${bugun.slice(0, 8)}01`;
  let bit = bugun;
  let hata: string | null = null;
  try {
    if (s.bas) bas = isoTarih(s.bas);
    if (s.bit) bit = isoTarih(s.bit);
  } catch (e) {
    hata = (e as Error).message;
  }
  const grup = (["urun", "musteri", "gun"].includes(s.grup ?? "") ? s.grup : "urun") as "urun" | "musteri" | "gun";
  // Ay sonu: varsayılan geçen ay (müşaviriler bir önceki ayı kapatır)
  const gecenAy = (() => {
    const [y, m] = bugun.split("-").map(Number) as [number, number];
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  })();
  const ay = /^\d{4}-(0[1-9]|1[0-2])$/.test(s.ay ?? "") ? s.ay! : gecenAy;

  const v = await kiraciOku(k, async (tx) => ({
    satis: rapor === "satis" ? await satisRaporu(tx, { baslangic: bas, bitis: bit }, grup) : [],
    stok: rapor === "stok" ? await stokDegeriRaporu(tx) : null,
    kz: rapor === "kar-zarar" ? await karZararRaporu(tx, { baslangic: bas, bitis: bit }) : null,
    kdv: rapor === "ay-sonu" ? await kdvOzeti(tx, ay) : null,
  }));
  const sekmeler = [
    ["satis", "Satış"],
    ["stok", "Stok değeri"],
    ["kar-zarar", "Kâr-zarar"],
    ["ay-sonu", "Ay sonu (müşavir)"],
  ] as const;
  const q = new URLSearchParams({ rapor, bas: tarihYazi(bas), bit: tarihYazi(bit), grup });

  return (
    <>
      <SayfaBasligi baslik="Raporlar">
        {izinVar(k, "raporlar", "disa_aktar") && rapor !== "kar-zarar" && rapor !== "ay-sonu" && (
          <>
            <DugmeBaglanti href={`/api/disa-aktar/rapor?bicim=xlsx&firma=${firma}&${q}`} tur="cerceve" boyut="kucuk" prefetch={false}>Excel</DugmeBaglanti>
            <DugmeBaglanti href={`/api/disa-aktar/rapor?bicim=pdf&firma=${firma}&${q}`} tur="cerceve" boyut="kucuk" prefetch={false}>PDF</DugmeBaglanti>
          </>
        )}
      </SayfaBasligi>
      <div className="mb-4 flex gap-1 overflow-x-auto border-b">
        {sekmeler.map(([kod, ad]) => (
          <Link key={kod} href={`${k.taban}/raporlar?rapor=${kod}`} className={cn("border-b-2 px-4 py-2 text-sm", rapor === kod ? "border-primary font-medium" : "border-transparent text-muted-foreground")}>
            {ad}
          </Link>
        ))}
      </div>
      {rapor !== "stok" && rapor !== "ay-sonu" && (
        <form className="mb-6 flex flex-wrap items-end gap-2">
          <input type="hidden" name="rapor" value={rapor} />
          <Girdi name="bas" defaultValue={tarihYazi(bas)} className="w-36" aria-label="Başlangıç" />
          <Girdi name="bit" defaultValue={tarihYazi(bit)} className="w-36" aria-label="Bitiş" />
          {rapor === "satis" && (
            <select name="grup" defaultValue={grup} className="h-10 rounded-md border bg-background px-3 text-sm">
              <option value="urun">Ürün bazlı</option>
              <option value="musteri">Müşteri bazlı</option>
              <option value="gun">Gün bazlı</option>
            </select>
          )}
          <Dugme type="submit" tur="ikincil">Uygula</Dugme>
        </form>
      )}
      {hata && <Uyari tur="hata" className="mb-4">{hata}</Uyari>}

      {rapor === "satis" && (
        <Tablo>
          <TBaslik>
            <TSatir>
              <TB>{grup === "urun" ? "Ürün" : grup === "musteri" ? "Müşteri" : "Tarih"}</TB>
              <TB className="text-right">{grup === "urun" ? "Miktar" : "Fatura adedi"}</TB>
              <TB className="text-right">Tutar (KDV hariç)</TB>
              <TB className="text-right">KDV</TB>
            </TSatir>
          </TBaslik>
          <TGovde>
            {v.satis.map((r) => (
              <TSatir key={r.anahtar}>
                <TH>{grup === "gun" ? tarihYazi(r.anahtar) : r.anahtar}</TH>
                <TH className="text-right tabular-nums">{miktarYazi(r.miktar)}</TH>
                <TH className="text-right tabular-nums">{tutarYazi(Number(r.tutarKurus))}</TH>
                <TH className="text-right tabular-nums">{tutarYazi(Number(r.kdvKurus))}</TH>
              </TSatir>
            ))}
            <TSatir className="bg-muted/50 font-semibold">
              <TH>Toplam</TH>
              <TH />
              <TH className="text-right tabular-nums">{tutarYazi(v.satis.reduce((a, r) => a + Number(r.tutarKurus), 0))}</TH>
              <TH className="text-right tabular-nums">{tutarYazi(v.satis.reduce((a, r) => a + Number(r.kdvKurus), 0))}</TH>
            </TSatir>
          </TGovde>
        </Tablo>
      )}

      {rapor === "stok" && v.stok && (
        <>
          <Istatistik etiket="Toplam stok değeri (alış fiyatıyla, KDV hariç)" deger={tl(v.stok.toplamKurus)} className="mb-4 max-w-sm" />
          <Tablo>
            <TBaslik>
              <TSatir>
                <TB>Ürün</TB>
                <TB className="text-right">Miktar</TB>
                <TB className="text-right">Alış fiyatı</TB>
                <TB className="text-right">Değer</TB>
              </TSatir>
            </TBaslik>
            <TGovde>
              {v.stok.satirlar.map((r) => (
                <TSatir key={r.id}>
                  <TH>{r.ad} <span className="text-xs text-muted-foreground">{r.stokKodu}</span></TH>
                  <TH className="text-right tabular-nums">{miktarYazi(r.miktar)}</TH>
                  <TH className="text-right tabular-nums">{tutarYazi(r.alisFiyatiKurus)}</TH>
                  <TH className="text-right tabular-nums">{tutarYazi(r.degerKurus)}</TH>
                </TSatir>
              ))}
            </TGovde>
          </Tablo>
        </>
      )}

      {rapor === "ay-sonu" && v.kdv && (
        <div className="space-y-4">
          <form className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="rapor" value="ay-sonu" />
            <Girdi type="month" name="ay" defaultValue={ay} className="w-44" aria-label="Ay" />
            <Dugme type="submit" tur="ikincil">Göster</Dugme>
            {izinVar(k, "raporlar", "disa_aktar") && (
              <DugmeBaglanti href={`/api/ay-sonu?firma=${firma}&ay=${ay}`} prefetch={false}>
                <Download /> Ay sonu paketini indir (Excel)
              </DugmeBaglanti>
            )}
          </form>
          <div className="grid grid-cols-3 gap-3">
            <Istatistik etiket="Hesaplanan KDV" deger={tl(v.kdv.hesaplanan)} alt="Satış faturaları" />
            <Istatistik etiket="İndirilecek KDV" deger={tl(v.kdv.indirilecek)} alt="Alış faturaları" />
            <Istatistik etiket={v.kdv.fark >= 0 ? "Ödenecek (ön hesap)" : "Devreden (ön hesap)"} deger={tl(Math.abs(v.kdv.fark))} />
          </div>
          <Tablo>
            <TBaslik>
              <TSatir>
                <TB>Taraf</TB>
                <TB>Oran</TB>
                <TB className="text-right">Belge</TB>
                <TB className="text-right">Matrah</TB>
                <TB className="text-right">KDV</TB>
              </TSatir>
            </TBaslik>
            <TGovde>
              {[...v.kdv.satis.map((x) => ({ ...x, taraf: "Satış" })), ...v.kdv.alis.map((x) => ({ ...x, taraf: "Alış" }))].map((x) => (
                <TSatir key={`${x.taraf}${x.oran}`}>
                  <TH>{x.taraf}</TH>
                  <TH>%{x.oran}</TH>
                  <TH className="text-right tabular-nums">{x.belge}</TH>
                  <TH className="text-right tabular-nums">{tutarYazi(x.matrahKurus)}</TH>
                  <TH className="text-right tabular-nums">{tutarYazi(x.kdvKurus)}</TH>
                </TSatir>
              ))}
              {v.kdv.satis.length + v.kdv.alis.length === 0 && (
                <TSatir>
                  <TH colSpan={5} className="text-center text-muted-foreground">Bu ay onaylı fatura yok.</TH>
                </TSatir>
              )}
            </TGovde>
          </Tablo>
          <p className="text-xs text-muted-foreground">
            Paket; KDV özeti, satış ve alış faturaları (e-belge numaralarıyla), tahsilat/ödemeler, kasa-banka hareketleri, ay sonu cari bakiyeleri, pazaryeri kesintileri ve stok değerini ayrı sayfalarda içerir. Tevkifat, istisna ve önceki dönem devri dahil değildir; beyanname yerine geçmez.
          </p>
        </div>
      )}

      {rapor === "kar-zarar" && v.kz && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Istatistik etiket="Net satış (KDV hariç)" deger={tl(v.kz.netSatisKurus)} />
          <Istatistik etiket="Satılan malın maliyeti" deger={tl(v.kz.satilanMalMaliyetiKurus)} alt="Güncel alış fiyatı × satılan miktar" />
          <Istatistik etiket="Brüt kâr" deger={tl(v.kz.brutKarKurus)} alt={`Marj: %${v.kz.brutKarMarji.toLocaleString("tr-TR")}`} />
          <Istatistik etiket="Diğer giderler (kasa çıkışları)" deger={tl(v.kz.digerGiderlerKurus)} />
          <Istatistik etiket="Net kâr (yaklaşık)" deger={tl(v.kz.netKarKurus)} />
          <Istatistik etiket="Dönem alışları" deger={tl(v.kz.alislarKurus)} alt="Bilgi amaçlı" />
          <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-3">
            Basitleştirilmiş yönetim raporudur; resmi gelir tablosu yerine geçmez.
          </p>
        </div>
      )}
    </>
  );
}
