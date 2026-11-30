import { notFound } from "next/navigation";
import Link from "next/link";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { cariGetir, cariHareketListesi } from "@/modules/cari/servis";
import { hesapListesi } from "@/modules/kasa/servis";
import { DugmeBaglanti, Istatistik, Kart, KartAdi, KartBaslik, KartIcerik, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { OnayliIslem } from "@/components/istemci";
import { tl, tutarYazi } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";
import { CariFormu } from "../cari-formu";
import { TahsilatFormu } from "./tahsilat-formu";
import { MesajFormu, OdemeLinkiFormu, OdemeLinkleri } from "./iletisim";
import { cariOdemeLinkleri, onlineTahsilatVar } from "@/modules/tahsilat/servis";
import { mesajKanallari, sonMesajlar } from "@/modules/mesaj/servis";
import { cepTelefonu } from "@/modules/baglanti/tanim";
import { cariSilEylemi } from "../eylemler";

const TIP: Record<string, string> = {
  devir: "Devir", satis_faturasi: "Satış faturası", alis_faturasi: "Alış faturası", satis_iade: "Satış iadesi",
  alis_iade: "Alış iadesi", tahsilat: "Tahsilat", odeme: "Ödeme", duzeltme: "Düzeltme/İptal",
};

export default async function CariDetay({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "cari");
  const v = await kiraciOku(k, async (tx) => {
    const c = await cariGetir(tx, id);
    if (!c) return null;
    const online = await onlineTahsilatVar(tx);
    return {
      c,
      hareketler: await cariHareketListesi(tx, id),
      hesaplar: await hesapListesi(tx),
      online,
      linkler: online ? await cariOdemeLinkleri(tx, id) : [],
      kanallar: await mesajKanallari(tx),
      mesajlar: await sonMesajlar(tx, { cariId: id, limit: 5 }),
    };
  });
  if (!v) notFound();
  const { c, hareketler, hesaplar } = v;
  const telefonVar = !!cepTelefonu(c.telefon);
  const yaz = izinVar(k, "cari", "olustur") && !k.saltOkunur;

  return (
    <>
      <SayfaBasligi baslik={c.unvan} aciklama={`${c.kod}${c.vergiNo ? ` · VKN ${c.vergiNo}` : ""}${c.tcKimlikNo ? ` · TCKN ${c.tcKimlikNo}` : ""}`}>
        {izinVar(k, "cari", "disa_aktar") && (
          <DugmeBaglanti href={`/api/disa-aktar/cari-ekstre?bicim=pdf&firma=${firma}&id=${id}`} tur="cerceve" boyut="kucuk" prefetch={false}>
            Ekstre (PDF)
          </DugmeBaglanti>
        )}
        {izinVar(k, "satis", "olustur") && !k.saltOkunur && (
          <DugmeBaglanti href={`${k.taban}/belgeler/yeni?yon=satis&tur=fatura&cari=${id}`} boyut="kucuk">
            Fatura kes
          </DugmeBaglanti>
        )}
        {izinVar(k, "cari", "sil") && !k.saltOkunur && (
          <OnayliIslem eylem={cariSilEylemi} onayMetni="Cari silinsin mi?" tur="tehlike" gizliAlanlar={{ id, taban: k.taban }}>
            Sil
          </OnayliIslem>
        )}
      </SayfaBasligi>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Istatistik etiket="Bakiye" deger={tl(Math.abs(c.bakiyeKurus))} alt={c.bakiyeKurus > 0 ? "Cari bize borçlu" : c.bakiyeKurus < 0 ? "Biz cariye borçluyuz" : "Kapalı"} />
        <Istatistik etiket="Risk limiti" deger={c.riskLimitiKurus === null ? "Limitsiz" : tl(c.riskLimitiKurus)} />
        <Istatistik etiket="Vade" deger={`${c.vadeGun} gün`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <h2 className="mb-3 text-lg font-semibold">Hesap hareketleri</h2>
          <Tablo>
            <TBaslik>
              <TSatir>
                <TB>Tarih</TB>
                <TB>İşlem</TB>
                <TB className="hidden md:table-cell">Vade</TB>
                <TB className="text-right">Borç</TB>
                <TB className="text-right">Alacak</TB>
                <TB className="text-right">Bakiye</TB>
              </TSatir>
            </TBaslik>
            <TGovde>
              {hareketler.map((h) => (
                <TSatir key={h.id}>
                  <TH className="whitespace-nowrap">{tarihYazi(h.tarih)}</TH>
                  <TH>
                    {h.belgeId ? (
                      <Link href={`${k.taban}/belgeler/${h.belgeId}`} className="hover:underline">{TIP[h.tip]}</Link>
                    ) : (
                      TIP[h.tip]
                    )}
                    <span className="block text-xs text-muted-foreground">{h.aciklama}</span>
                  </TH>
                  <TH className="hidden md:table-cell">{tarihYazi(h.vadeTarihi)}</TH>
                  <TH className="text-right tabular-nums">{h.borcKurus ? tutarYazi(h.borcKurus) : ""}</TH>
                  <TH className="text-right tabular-nums">{h.alacakKurus ? tutarYazi(h.alacakKurus) : ""}</TH>
                  <TH className="text-right font-medium tabular-nums">{tutarYazi(h.bakiyeKurus)}</TH>
                </TSatir>
              ))}
              {hareketler.length === 0 && (
                <TSatir>
                  <TH colSpan={6} className="text-center text-muted-foreground">Hareket yok</TH>
                </TSatir>
              )}
            </TGovde>
          </Tablo>
        </div>
        {yaz && (
          <div className="space-y-4">
            <Kart className="h-fit">
              <KartBaslik>
                <KartAdi>Tahsilat / Ödeme</KartAdi>
              </KartBaslik>
              <KartIcerik>
                <TahsilatFormu cariId={id} hesaplar={hesaplar.map((h) => ({ id: h.id, ad: h.ad }))} />
              </KartIcerik>
            </Kart>
            {v.online && (
              <Kart className="h-fit">
                <KartBaslik>
                  <KartAdi>Online ödeme bağlantısı</KartAdi>
                </KartBaslik>
                <KartIcerik className="space-y-4">
                  <OdemeLinkiFormu
                    cariId={id}
                    varsayilanTutar={c.bakiyeKurus > 0 ? tutarYazi(c.bakiyeKurus) : ""}
                    mesajVar={v.kanallar.length > 0}
                    telefonVar={telefonVar}
                    epostaVar={!!c.eposta}
                  />
                  <OdemeLinkleri
                    linkler={v.linkler.map((l) => ({ id: l.id, url: l.url, tutar: tl(l.tutarKurus), durum: l.durum, suresiDoldu: l.suresiDoldu, tarih: tarihYazi(l.createdAt) }))}
                  />
                </KartIcerik>
              </Kart>
            )}
            {v.kanallar.length > 0 && telefonVar && (
              <Kart className="h-fit">
                <KartBaslik>
                  <KartAdi>{v.kanallar[0] === "whatsapp" ? "WhatsApp" : "SMS"} gönder</KartAdi>
                </KartBaslik>
                <KartIcerik className="space-y-3">
                  <MesajFormu cariId={id} />
                  {v.mesajlar.length > 0 && (
                    <ul className="space-y-1 border-t pt-3 text-xs text-muted-foreground">
                      {v.mesajlar.map(({ m }) => (
                        <li key={m.id} className="truncate" title={m.hata ?? m.metin}>
                          {tarihYazi(m.createdAt)} · {m.kanal === "sms" ? "SMS" : "WhatsApp"} · {m.durum === "gonderildi" ? "✓" : m.durum === "hata" ? "✗" : "…"} {m.metin}
                        </li>
                      ))}
                    </ul>
                  )}
                </KartIcerik>
              </Kart>
            )}
          </div>
        )}
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">Cari kartı</h2>
      <Kart className="p-5">
        <CariFormu
          taban={k.taban}
          saltOkunur={!izinVar(k, "cari", "duzenle") || k.saltOkunur}
          v={{
            id: c.id,
            tip: c.tip,
            kod: c.kod,
            unvan: c.unvan,
            vergiNo: c.vergiNo ?? c.tcKimlikNo,
            vergiDairesi: c.vergiDairesi,
            adres: c.adres,
            il: c.il,
            ilce: c.ilce,
            telefon: c.telefon,
            eposta: c.eposta,
            riskLimiti: c.riskLimitiKurus === null ? "" : tutarYazi(c.riskLimitiKurus),
            vadeGun: c.vadeGun,
            notlar: c.notlar,
          }}
        />
      </Kart>
    </>
  );
}
