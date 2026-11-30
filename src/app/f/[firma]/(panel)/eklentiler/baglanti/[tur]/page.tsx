import Link from "next/link";
import { notFound } from "next/navigation";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { hesapGetir, kimlikCoz } from "@/modules/baglanti/servis";
import { servisHaritasi } from "@/modules/baglanti/servisler";
import { sonMesajlar } from "@/modules/mesaj/servis";
import { sonEbelgeler } from "@/modules/ebelge/servis";
import { aktarimOzeti, sonAktarimlar } from "@/modules/muhasebe/servis";
import { Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, Rozet, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir, Uyari } from "@/components/ui";
import { tl } from "@/lib/para";
import { bugunIso, gunEkle, tarihSaatYazi, tarihYazi } from "@/lib/tarih";
import { BaglantiFormu, BaglantiIslemleri, ParasutGecmisFormu, ParasutYenidenDugmesi, TestMesajiFormu } from "../formlar";

export async function generateMetadata({ params }: { params: Promise<{ tur: string }> }) {
  return { title: servisHaritasi.get((await params).tur)?.ad ?? "Bağlantı" };
}

const DURUM = { beklemede: ["Kuyrukta", "uyari"], gonderildi: ["Gönderildi", "basari"], hata: ["Gönderilemedi", "tehlike"] } as const;

export default async function BaglantiSayfasi({ params }: { params: Promise<{ firma: string; tur: string }> }) {
  const p = await params;
  const servis = servisHaritasi.get(p.tur);
  if (!servis) notFound();
  const k = await kiraciGetir(p.firma);
  sayfaIzni(k, "eklentiler");
  const acik = k.aktifEklentiler.has(servis.eklenti);
  const duzenler = izinVar(k, "eklentiler", "duzenle") && !k.saltOkunur;
  const mesajServisi = servis.tur === "netgsm" || servis.tur === "whatsapp";
  const v = await kiraciOku(k, async (tx) => {
    const h = await hesapGetir(tx, servis.tur);
    return {
      h,
      mesajlar: h && mesajServisi ? await sonMesajlar(tx, { kanal: servis.tur === "netgsm" ? "sms" : "whatsapp", limit: 30 }) : [],
      ebelgeler: h && servis.tur === "nilvera" ? await sonEbelgeler(tx, 30) : [],
      aktarimlar: h && servis.tur === "parasut" ? await sonAktarimlar(tx, 50) : [],
      aktarimSayilari: h && servis.tur === "parasut" ? await aktarimOzeti(tx) : {},
    };
  });
  const degerler: Record<string, string> = {};
  if (v.h && duzenler) {
    try {
      const kimlik = kimlikCoz(v.h);
      for (const a of servis.alanlar) if (a.acik) degerler[a.ad] = kimlik[a.ad] ?? "";
    } catch {
      // Okunamayan eski kayıt: alanlar boş gösterilir
    }
  }
  const alanlar = servis.alanlar.map(({ ad, etiket, tip, secenekler, ipucu, acik, istegeBagli }) => ({ ad, etiket, tip, secenekler, ipucu, acik, istegeBagli }));

  return (
    <>
      <SayfaBasligi baslik={servis.ad} aciklama={servis.aciklama}>
        <Link href={`${k.taban}/eklentiler`} className="text-sm text-primary">
          ← Eklentiler
        </Link>
      </SayfaBasligi>
      {!acik && <Uyari tur="uyari">{servis.ad} eklentisi kapalı; Eklentiler sayfasından açın.</Uyari>}
      {acik && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Kart>
            <KartBaslik>
              <KartAdi className="flex items-center justify-between gap-2">
                Bağlantı
                {v.h && <Rozet tur={v.h.sonHata ? "tehlike" : v.h.aktif ? "basari" : "gri"}>{v.h.sonHata ? "Hata var" : v.h.aktif ? "Bağlı" : "Durduruldu"}</Rozet>}
              </KartAdi>
              {v.h?.sonHata && <KartAciklama className="text-destructive">{v.h.sonHata}</KartAciklama>}
            </KartBaslik>
            <KartIcerik className="space-y-4">
              {duzenler ? (
                <>
                  {v.h && <BaglantiIslemleri tur={servis.tur} aktif={v.h.aktif} />}
                  <BaglantiFormu tur={servis.tur} alanlar={alanlar} yardim={servis.yardim} kayitli={!!v.h} degerler={degerler} />
                </>
              ) : (
                <p className="text-sm text-muted-foreground">{v.h ? "Bağlantı kurulu." : "Bağlantı kurulmamış."} Ayarları değiştirme yetkiniz yok.</p>
              )}
            </KartIcerik>
          </Kart>

          <div className="space-y-4">
            {v.h && mesajServisi && duzenler && (
              <Kart>
                <KartBaslik>
                  <KartAdi>Deneme mesajı</KartAdi>
                  <KartAciklama>
                    {servis.tur === "whatsapp"
                      ? "Mesaj, onaylı şablonunuzun {{1}} alanına yazılır."
                      : "Bilgilendirme amaçlı tek SMS (Netgsm kredinizden düşer)."}
                  </KartAciklama>
                </KartBaslik>
                <KartIcerik>
                  <TestMesajiFormu tur={servis.tur} />
                </KartIcerik>
              </Kart>
            )}
            {mesajServisi && (
              <Kart>
                <KartBaslik>
                  <KartAdi>Otomatik mesajlar</KartAdi>
                  <KartAciklama>
                    Kargo bildirimi ve tahsilat hatırlatması bu eklentinin ayarlarından açılır (Eklentiler → {servis.tur === "netgsm" ? "SMS" : "WhatsApp"} → Ayarlar). İkisi de bağlıysa önce WhatsApp kullanılır.
                  </KartAciklama>
                </KartBaslik>
              </Kart>
            )}
            {servis.tur === "geliver" && (
              <Kart>
                <KartBaslik>
                  <KartAdi>Nasıl çalışır?</KartAdi>
                </KartBaslik>
                <KartIcerik className="space-y-2 text-sm text-muted-foreground">
                  <p>Sipariş hazırlama ekranında siparişleri seçip &quot;Kargo etiketi al&quot;a basın. Kargo firmalarının fiyatları alınır, seçiminize göre (en ucuz, en hızlı ya da belirli firma) etiket satın alınır.</p>
                  <p>Etiket (PDF) ve takip bağlantısı sipariş kartında görünür. Kargo paketi teslim alınca sipariş kendiliğinden &quot;Kargoya verildi&quot; olur ve SMS/WhatsApp bağlıysa müşteriye takip numarası gider.</p>
                  <p>Trendyol, Hepsiburada ve N11 siparişlerinin etiketi o pazaryerinin anlaşmalı kargosuyla, pazaryeri panelinden alınır.</p>
                </KartIcerik>
              </Kart>
            )}
            {servis.tur === "parasut" && v.h && duzenler && (
              <Kart>
                <KartBaslik>
                  <KartAdi>Geçmiş faturaları aktar</KartAdi>
                  <KartAciklama>
                    Bağlantıdan sonra onaylanan faturalar kendiliğinden gider. Daha önceki faturalar için tarih aralığı seçin; aynı fatura iki kez aktarılmaz.
                  </KartAciklama>
                </KartBaslik>
                <KartIcerik className="space-y-3">
                  <div className="flex flex-wrap gap-2 text-sm">
                    <Rozet tur="basari">{v.aktarimSayilari.aktarildi ?? 0} aktarıldı</Rozet>
                    <Rozet tur="uyari">{v.aktarimSayilari.beklemede ?? 0} kuyrukta</Rozet>
                    <Rozet tur={(v.aktarimSayilari.hata ?? 0) > 0 ? "tehlike" : "gri"}>{v.aktarimSayilari.hata ?? 0} hata</Rozet>
                  </div>
                  <ParasutGecmisFormu varsayilanBaslangic={gunEkle(bugunIso(), -30)} bugun={bugunIso()} />
                  {(v.aktarimSayilari.hata ?? 0) > 0 && <ParasutYenidenDugmesi />}
                </KartIcerik>
              </Kart>
            )}
            {servis.tur === "nilvera" && (
              <Kart>
                <KartBaslik>
                  <KartAdi>Nasıl çalışır?</KartAdi>
                </KartBaslik>
                <KartIcerik className="space-y-2 text-sm text-muted-foreground">
                  <p>Onaylı satış faturasında &quot;e-Belge gönder&quot;e basın. Alıcının vergi/TC kimlik numarası GİB listesinde sorgulanır: e-Fatura mükellefiyse e-Fatura, değilse e-Arşiv kesilir.</p>
                  <p>Eklenti ayarlarında &quot;otomatik gönder&quot; açıksa onaylanan her satış faturası kendiliğinden gider.</p>
                  <p>Vergi numarası olmayan müşteriye nihai tüketici (11111111111) olarak e-Arşiv kesilir. KDV %0 satırlı faturalar istisna kodu gerektirdiğinden Nilvera portalından kesilmelidir.</p>
                </KartIcerik>
              </Kart>
            )}
          </div>

          {mesajServisi && v.mesajlar.length > 0 && (
            <div className="lg:col-span-2">
              <h2 className="mb-2 font-semibold">Son mesajlar</h2>
              <Tablo>
                <TBaslik>
                  <TSatir>
                    <TB>Zaman</TB>
                    <TB>Alıcı</TB>
                    <TB>Mesaj</TB>
                    <TB>Durum</TB>
                  </TSatir>
                </TBaslik>
                <TGovde>
                  {v.mesajlar.map(({ m, cari }) => (
                    <TSatir key={m.id}>
                      <TH className="whitespace-nowrap text-xs">{tarihSaatYazi(m.createdAt)}</TH>
                      <TH className="whitespace-nowrap">
                        {cari ?? ""} <span className="text-xs text-muted-foreground">{m.alici}</span>
                      </TH>
                      <TH className="max-w-md truncate" title={m.metin}>
                        {m.metin}
                      </TH>
                      <TH>
                        <Rozet tur={DURUM[m.durum as keyof typeof DURUM]?.[1] ?? "gri"} title={m.hata ?? undefined}>
                          {DURUM[m.durum as keyof typeof DURUM]?.[0] ?? m.durum}
                        </Rozet>
                      </TH>
                    </TSatir>
                  ))}
                </TGovde>
              </Tablo>
            </div>
          )}

          {servis.tur === "parasut" && v.aktarimlar.length > 0 && (
            <div className="lg:col-span-2">
              <h2 className="mb-2 font-semibold">Son aktarımlar</h2>
              <Tablo>
                <TBaslik>
                  <TSatir>
                    <TB>Fatura</TB>
                    <TB>Tarih</TB>
                    <TB>Tür</TB>
                    <TB className="text-right">Tutar</TB>
                    <TB>Durum</TB>
                  </TSatir>
                </TBaslik>
                <TGovde>
                  {v.aktarimlar.map((a) => (
                    <TSatir key={a.id}>
                      <TH>
                        <Link href={`${k.taban}/belgeler/${a.belgeId}`} className="hover:underline">
                          {a.belgeNo}
                        </Link>
                      </TH>
                      <TH className="whitespace-nowrap">{tarihYazi(a.tarih)}</TH>
                      <TH>{a.yon === "satis" ? "Satış" : "Alış"}</TH>
                      <TH className="text-right tabular-nums">{tl(a.toplam)}</TH>
                      <TH>
                        <span className="flex items-center gap-2">
                          <Rozet tur={a.durum === "aktarildi" ? (a.hata ? "uyari" : "basari") : a.durum === "hata" ? "tehlike" : "gri"} title={a.hata ?? undefined}>
                            {a.durum === "aktarildi" ? "Paraşüt'te" : a.durum === "hata" ? "Hata" : `Kuyrukta${a.deneme ? ` (${a.deneme}. deneme)` : ""}`}
                          </Rozet>
                          {a.hata && <span className="max-w-xs truncate text-xs text-muted-foreground" title={a.hata}>{a.hata}</span>}
                          {a.durum === "hata" && duzenler && <ParasutYenidenDugmesi id={a.id} etiket="Tekrar" />}
                        </span>
                      </TH>
                    </TSatir>
                  ))}
                </TGovde>
              </Tablo>
            </div>
          )}

          {servis.tur === "nilvera" && v.ebelgeler.length > 0 && (
            <div className="lg:col-span-2">
              <h2 className="mb-2 font-semibold">Son e-belgeler</h2>
              <Tablo>
                <TBaslik>
                  <TSatir>
                    <TB>Fatura</TB>
                    <TB>Müşteri</TB>
                    <TB>Tür</TB>
                    <TB className="text-right">Tutar</TB>
                    <TB>Durum</TB>
                  </TSatir>
                </TBaslik>
                <TGovde>
                  {v.ebelgeler.map(({ e, belgeNo, tutar, cari }) => (
                    <TSatir key={e.id}>
                      <TH>
                        <Link href={`${k.taban}/belgeler/${e.belgeId}`} className="hover:underline">
                          {e.belgeNo ?? belgeNo}
                        </Link>
                      </TH>
                      <TH>{cari}</TH>
                      <TH>{e.tur === "efatura" ? "e-Fatura" : "e-Arşiv"}</TH>
                      <TH className="text-right tabular-nums">{tl(tutar)}</TH>
                      <TH>
                        <Rozet tur={e.durum === "gonderildi" ? "basari" : "tehlike"} title={e.hata ?? undefined}>
                          {e.durum === "gonderildi" ? "GİB'e iletildi" : "Hata"}
                        </Rozet>
                      </TH>
                    </TSatir>
                  ))}
                </TGovde>
              </Tablo>
            </div>
          )}
        </div>
      )}
    </>
  );
}
