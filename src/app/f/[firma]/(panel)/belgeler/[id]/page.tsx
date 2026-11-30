import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Pencil } from "lucide-react";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { belgeDetay } from "@/modules/satis/servis";
import { BELGE_DURUMLARI, BELGE_TURLERI, BELGE_YONLERI, SONRAKI_TUR } from "@/modules/satis/sema";
import { DugmeBaglanti, Kart, Rozet, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { OnayliIslem } from "@/components/istemci";
import { miktarYazi, tutarYazi } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";
import { belgeDonusturEylemi, belgeEpostaEylemi, belgeIptalEylemi, belgeOnaylaEylemi, ebelgeGonderEylemi } from "../eylemler";
import { ebelgeDurumu } from "@/modules/ebelge/servis";

export default async function BelgeDetay({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "satis");
  const [d, eb] = await kiraciOku(k, async (tx) => [await belgeDetay(tx, id), await ebelgeDurumu(tx, id)] as const);
  if (!d) notFound();
  const ebelgeAcik = k.aktifEklentiler.has("efatura") && d.tur === "fatura" && d.yon === "satis";
  const t = k.taban;
  const yaz = !k.saltOkunur;
  const olustur = izinVar(k, "satis", "olustur") && yaz;
  const durumRenk = { taslak: "gri", onaylandi: "basari", donusturuldu: "varsayilan", iptal: "tehlike" } as const;

  return (
    <>
      <SayfaBasligi baslik={`${BELGE_YONLERI[d.yon]} ${BELGE_TURLERI[d.tur].toLocaleLowerCase("tr-TR")} · ${d.belgeNo}`} aciklama={`${d.cari?.unvan ?? ""} · ${tarihYazi(d.tarih)}`}>
        <DugmeBaglanti href={`/api/pdf/belge/${id}?firma=${firma}`} tur="cerceve" boyut="kucuk" prefetch={false} target="_blank">
          <Download /> PDF
        </DugmeBaglanti>
        {k.aktifEklentiler.has("eposta") && d.cari?.eposta && yaz && (
          <OnayliIslem eylem={belgeEpostaEylemi} onayMetni={`${d.cari.eposta} adresine e-posta gönderilsin mi?`} gizliAlanlar={{ id }}>
            E-posta gönder
          </OnayliIslem>
        )}
        {ebelgeAcik && eb?.durum === "gonderildi" && (
          <DugmeBaglanti href={`/api/ebelge/${eb.id}/pdf?firma=${firma}`} tur="cerceve" boyut="kucuk" prefetch={false} target="_blank">
            <Download /> {eb.tur === "efatura" ? "e-Fatura" : "e-Arşiv"} PDF
          </DugmeBaglanti>
        )}
        {ebelgeAcik && d.durum === "onaylandi" && eb?.durum !== "gonderildi" && olustur && (
          <OnayliIslem
            eylem={ebelgeGonderEylemi}
            tur="ana"
            onayMetni="Fatura GİB'e e-belge olarak gönderilsin mi? Alıcı e-Fatura mükellefiyse e-Fatura, değilse e-Arşiv kesilir. Gönderilen e-belge geri alınamaz, yalnız iptal edilebilir."
            gizliAlanlar={{ id }}
          >
            e-Belge gönder
          </OnayliIslem>
        )}
        {d.durum === "taslak" && izinVar(k, "satis", "duzenle") && yaz && (
          <DugmeBaglanti href={`${t}/belgeler/${id}/duzenle`} tur="cerceve" boyut="kucuk">
            <Pencil /> Düzenle
          </DugmeBaglanti>
        )}
        {d.durum === "taslak" && olustur && d.tur !== "teklif" && (
          <OnayliIslem
            eylem={belgeOnaylaEylemi}
            tur="ana"
            onayMetni={d.tur === "fatura" ? "Fatura onaylansın mı? Stok ve cari hesaba işlenecek." : d.tur === "irsaliye" ? "İrsaliye onaylansın mı? Stok hareketi oluşacak." : "Belge onaylansın mı?"}
            gizliAlanlar={{ id }}
          >
            Onayla
          </OnayliIslem>
        )}
        {olustur &&
          (d.durum === "onaylandi" || (d.tur === "teklif" && d.durum === "taslak")) &&
          SONRAKI_TUR[d.tur]?.map((h) => (
            <OnayliIslem key={h} eylem={belgeDonusturEylemi} gizliAlanlar={{ id, hedef: h, taban: t }} onayMetni={`${BELGE_TURLERI[h]} oluşturulsun mu?`}>
              {BELGE_TURLERI[h]}&apos;a dönüştür
            </OnayliIslem>
          ))}
        {d.durum !== "iptal" && izinVar(k, "satis", "sil") && yaz && (
          <OnayliIslem eylem={belgeIptalEylemi} tur="tehlike" onayMetni="Belge iptal edilsin mi? Stok, cari ve kasa etkileri ters kayıtla geri alınır." gizliAlanlar={{ id }}>
            İptal et
          </OnayliIslem>
        )}
      </SayfaBasligi>

      <div className="mb-6 flex flex-wrap gap-3 text-sm">
        <Rozet tur={durumRenk[d.durum]}>{BELGE_DURUMLARI[d.durum]}</Rozet>
        {d.vadeTarihi && <span className="text-muted-foreground">Vade: {tarihYazi(d.vadeTarihi)}</span>}
        {ebelgeAcik && eb && (
          <Rozet tur={eb.durum === "gonderildi" ? "basari" : "tehlike"} title={eb.hata ?? undefined}>
            {eb.durum === "gonderildi" ? `${eb.tur === "efatura" ? "e-Fatura" : "e-Arşiv"} gönderildi${eb.belgeNo ? ` · ${eb.belgeNo}` : ""}` : "e-Belge gönderilemedi"}
          </Rozet>
        )}
        {ebelgeAcik && eb?.durum === "hata" && <span className="w-full text-xs text-destructive">{eb.hata}</span>}
        {d.kaynak && (
          <span className="text-muted-foreground">
            Kaynak: <Link href={`${t}/belgeler/${d.kaynak.id}`} className="text-primary">{d.kaynak.belgeNo}</Link>
          </span>
        )}
        {d.turetilen.map((x) => (
          <span key={x.id} className="text-muted-foreground">
            → <Link href={`${t}/belgeler/${x.id}`} className="text-primary">{x.belgeNo}</Link> ({BELGE_TURLERI[x.tur]})
          </span>
        ))}
      </div>

      <Tablo>
        <TBaslik>
          <TSatir>
            <TB>#</TB>
            <TB>Açıklama</TB>
            <TB className="text-right">Miktar</TB>
            <TB className="text-right">Birim fiyat</TB>
            <TB className="hidden text-right md:table-cell">İsk.</TB>
            <TB className="hidden text-right md:table-cell">KDV</TB>
            <TB className="text-right">Tutar</TB>
          </TSatir>
        </TBaslik>
        <TGovde>
          {d.satirlar.map((s) => (
            <TSatir key={s.id}>
              <TH>{s.sira}</TH>
              <TH>{s.urunId ? <Link href={`${t}/urunler/${s.urunId}`} className="hover:underline">{s.aciklama}</Link> : s.aciklama}</TH>
              <TH className="text-right tabular-nums">{miktarYazi(s.miktar)} {s.birim}</TH>
              <TH className="text-right tabular-nums">{tutarYazi(s.birimFiyatKurus)}</TH>
              <TH className="hidden text-right md:table-cell">{s.iskontoYuzdeX100 ? `%${(s.iskontoYuzdeX100 / 100).toLocaleString("tr-TR")}` : ""}</TH>
              <TH className="hidden text-right md:table-cell">%{s.kdvOrani}</TH>
              <TH className="text-right tabular-nums">{tutarYazi(s.tutarKurus)}</TH>
            </TSatir>
          ))}
        </TGovde>
      </Tablo>

      <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:justify-between">
        <Kart className="flex-1 p-4 text-sm lg:max-w-md">{d.notlar ?? <span className="text-muted-foreground">Not yok</span>}</Kart>
        <dl className="w-full space-y-1 text-sm lg:w-72">
          <div className="flex justify-between"><dt>Ara toplam</dt><dd className="tabular-nums">{tutarYazi(d.araToplamKurus)} ₺</dd></div>
          {d.iskontoKurus > 0 && <div className="flex justify-between"><dt>İskonto</dt><dd className="tabular-nums">-{tutarYazi(d.iskontoKurus)} ₺</dd></div>}
          <div className="flex justify-between"><dt>KDV</dt><dd className="tabular-nums">{tutarYazi(d.kdvToplamKurus)} ₺</dd></div>
          <div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Genel toplam</dt><dd className="tabular-nums">{tutarYazi(d.genelToplamKurus)} ₺</dd></div>
        </dl>
      </div>
    </>
  );
}
