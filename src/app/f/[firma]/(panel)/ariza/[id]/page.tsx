import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckSquare, Square } from "lucide-react";
import { izinVar, kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { arizaDetay, GECISLER } from "@/modules/ariza/servis";
import { ACIK_DURUMLAR, DURUMLAR, type Durum } from "@/modules/ariza/sema";
import { DugmeBaglanti, Kart, KartAdi, KartBaslik, KartIcerik, SayfaBasligi, Uyari } from "@/components/ui";
import { OnayliIslem } from "@/components/istemci";
import { tl } from "@/lib/para";
import { tarihSaatYazi, tarihYazi } from "@/lib/tarih";
import { arizaSilEylemi, durumEylemi, faturalaEylemi, kontrolEylemi, uzerimeAlEylemi } from "../eylemler";
import { DurumRozet, OncelikRozet, SlaYazisi } from "../ortak";
import { CozumFormu, YorumFormu } from "./formlar";

export const metadata = { title: "Arıza kaydı" };

const DUGME: Partial<Record<Durum, string>> = {
  islemde: "İşleme al",
  beklemede: "Beklemeye al",
  cozuldu: "Çözüldü",
  kapandi: "Kapat",
  iptal: "İptal et",
  acik: "Yeniden aç",
  atandi: "Atandı'ya al",
};

export default async function ArizaDetay({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "ariza");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await kiraciOku(k, (tx) => arizaDetay(tx, id));
  if (!d) notFound();
  const a = d.ariza;
  const t = k.taban;
  const duzenler = izinVar(k, "ariza", "duzenle") && !k.saltOkunur;
  const acik = ACIK_DURUMLAR.includes(a.durum as Durum);
  const gecisler = GECISLER[a.durum as Durum].filter((x) => x !== "atandi" || a.atananKullaniciId);
  const faturaVar = izinVar(k, "satis", "olustur");

  return (
    <>
      <SayfaBasligi baslik={a.baslik} aciklama={`${a.no} · ${a.tur === "bakim" ? "Bakım iş emri" : "Arıza kaydı"} · ${tarihSaatYazi(a.createdAt)}${d.olusturan ? ` · ${d.olusturan}` : ""}`}>
        {duzenler && !["kapandi", "iptal"].includes(a.durum) && <DugmeBaglanti href={`${t}/ariza/${a.id}/duzenle`} tur="cerceve" boyut="kucuk">Düzenle</DugmeBaglanti>}
        {izinVar(k, "ariza", "sil") && !k.saltOkunur && !a.faturaBelgeId && (
          <OnayliIslem eylem={arizaSilEylemi} gizliAlanlar={{ id: a.id, taban: t }} onayMetni={`${a.no} silinsin mi?`} tur="hayalet">
            Sil
          </OnayliIslem>
        )}
      </SayfaBasligi>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Kart>
            <KartIcerik className="space-y-4 pt-5">
              <div className="flex flex-wrap items-center gap-2">
                <OncelikRozet o={a.oncelik} />
                <DurumRozet d={a.durum} />
                <SlaYazisi hedef={a.slaHedefAt} durum={a.durum} />
              </div>
              {a.aciklama && <p className="whitespace-pre-wrap text-sm">{a.aciklama}</p>}
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <Bilgi ad="Konum" deger={d.konum ? `${d.kat ? `${d.kat} · ` : ""}${d.konum}` : null} />
                <Bilgi ad="Kategori" deger={d.kategori} />
                <Bilgi ad="Ekipman" deger={d.ekipman ? `${d.ekipman}${d.ekipmanKod ? ` (${d.ekipmanKod})` : ""}` : null} />
                <Bilgi ad="Bildiren" deger={a.bildiren} />
                <Bilgi ad="Atanan" deger={d.atanan ?? "Atanmadı"} />
                <Bilgi ad="Masraf carisi" deger={d.cari ? (izinVar(k, "cari") && a.cariId ? <Link className="underline" href={`${t}/cariler/${a.cariId}`}>{d.cari}</Link> : d.cari) : null} />
                {a.planlananTarih && <Bilgi ad="Planlanan gün" deger={tarihYazi(a.planlananTarih)} />}
                <Bilgi ad="Hedef çözüm" deger={a.slaHedefAt ? tarihSaatYazi(a.slaHedefAt) : null} />
                {a.mudahaleAt && <Bilgi ad="İlk müdahale" deger={tarihSaatYazi(a.mudahaleAt)} />}
                {a.cozulduAt && <Bilgi ad="Çözüldü" deger={tarihSaatYazi(a.cozulduAt)} />}
              </dl>
              {duzenler && (
                <div className="flex flex-wrap gap-2 border-t pt-4">
                  {acik && a.atananKullaniciId !== k.kullanici.id && (
                    <OnayliIslem eylem={uzerimeAlEylemi} gizliAlanlar={{ id: a.id }} tur="ana">Üzerime al</OnayliIslem>
                  )}
                  {gecisler.map((g) => (
                    <OnayliIslem
                      key={g}
                      eylem={durumEylemi}
                      gizliAlanlar={{ id: a.id, durum: g }}
                      tur={g === "cozuldu" ? "ana" : "cerceve"}
                      onayMetni={g === "iptal" ? "Kayıt iptal edilsin mi?" : undefined}
                    >
                      {DUGME[g] ?? DURUMLAR[g]}
                    </OnayliIslem>
                  ))}
                </div>
              )}
            </KartIcerik>
          </Kart>

          {a.kontrolListesi.length > 0 && (
            <Kart>
              <KartBaslik><KartAdi>Kontrol listesi</KartAdi></KartBaslik>
              <KartIcerik>
                <ul className="space-y-1">
                  {a.kontrolListesi.map((m, i) => (
                    <li key={i} className="flex items-center gap-2 text-sm">
                      {duzenler ? (
                        <OnayliIslem eylem={kontrolEylemi} gizliAlanlar={{ id: a.id, sira: String(i), tamam: m.tamam ? "0" : "1" }} tur="hayalet" boyut="ikon">
                          {m.tamam ? <CheckSquare className="h-4 w-4 text-success" /> : <Square className="h-4 w-4" />}
                        </OnayliIslem>
                      ) : m.tamam ? <CheckSquare className="h-4 w-4 text-success" /> : <Square className="h-4 w-4" />}
                      <span className={m.tamam ? "text-muted-foreground line-through" : ""}>{m.madde}</span>
                    </li>
                  ))}
                </ul>
              </KartIcerik>
            </Kart>
          )}

          <Kart>
            <KartBaslik><KartAdi>Çözüm ve maliyet</KartAdi></KartBaslik>
            <KartIcerik className="space-y-4">
              {duzenler ? (
                <CozumFormu id={a.id} cozumNotu={a.cozumNotu ?? ""} maliyet={a.maliyetKurus ? (a.maliyetKurus / 100).toFixed(2).replace(".", ",") : ""} kilitli={!!a.faturaBelgeId} />
              ) : (
                <div className="text-sm">
                  <p className="whitespace-pre-wrap">{a.cozumNotu ?? "—"}</p>
                  <p className="mt-2 text-muted-foreground">Maliyet: {tl(a.maliyetKurus)}</p>
                </div>
              )}
              {a.faturaBelgeId ? (
                <Uyari tur="basari">
                  Kiracıya fatura kesildi:{" "}
                  {izinVar(k, "satis") ? <Link className="font-medium underline" href={`${t}/belgeler/${a.faturaBelgeId}`}>{d.faturaNo}</Link> : d.faturaNo}
                  {d.faturaDurum === "taslak" && " (taslak — kontrol edip onaylayın)"}
                </Uyari>
              ) : (
                duzenler &&
                faturaVar &&
                ["cozuldu", "kapandi"].includes(a.durum) &&
                a.maliyetKurus > 0 &&
                a.cariId && (
                  <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                    <OnayliIslem eylem={faturalaEylemi} gizliAlanlar={{ id: a.id, taban: t }} tur="ana" onayMetni={`${d.cari} carisine ${tl(a.maliyetKurus)} + KDV taslak fatura oluşturulsun mu?`}>
                      Kiracıya faturala
                    </OnayliIslem>
                    <span className="text-xs text-muted-foreground">{d.cari} · {tl(a.maliyetKurus)} + KDV, taslak olarak açılır</span>
                  </div>
                )
              )}
            </KartIcerik>
          </Kart>
        </div>

        <Kart className="h-fit">
          <KartBaslik><KartAdi>Geçmiş</KartAdi></KartBaslik>
          <KartIcerik className="space-y-4">
            {!k.saltOkunur && <YorumFormu id={a.id} />}
            <ol className="space-y-3 border-l pl-4">
              {d.hareketler.map((h) => (
                <li key={h.id} className="text-sm">
                  <p className={h.tip === "yorum" ? "" : "text-muted-foreground"}>{h.metin}</p>
                  <p className="text-xs text-muted-foreground">{h.kisi ?? "Sistem"} · {tarihSaatYazi(h.zaman)}</p>
                </li>
              ))}
            </ol>
          </KartIcerik>
        </Kart>
      </div>
    </>
  );
}

function Bilgi({ ad, deger }: { ad: string; deger: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{ad}</dt>
      <dd>{deger ?? "—"}</dd>
    </div>
  );
}
