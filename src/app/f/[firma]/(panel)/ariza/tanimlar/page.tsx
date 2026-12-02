import Link from "next/link";
import { izinVar, kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { cariSecenekleri, slaSaatleri, tanimlar } from "@/modules/ariza/servis";
import { KONUM_TURLERI } from "@/modules/ariza/sema";
import { Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { OnayliIslem } from "@/components/istemci";
import { ekipmanSilEylemi, konumSilEylemi } from "../eylemler";
import { EkipmanFormu, KategoriFormu, KonumFormu, SlaFormu } from "./formlar";

export const metadata = { title: "Arıza tanımları" };

export default async function Tanimlar({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ konum?: string; ekipman?: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ariza", "duzenle");
  const s = await searchParams;
  const t = k.taban;
  const [d, cariler, sla] = await kiraciOku(k, (tx) => Promise.all([tanimlar(tx), izinVar(k, "cari") ? cariSecenekleri(tx) : null, slaSaatleri(tx)]));
  const konumDuz = d.konumlar.find((x) => x.id === s.konum);
  const ekipmanDuz = d.ekipmanlar.find((x) => x.id === s.ekipman);
  const yaz = !k.saltOkunur;

  return (
    <>
      <SayfaBasligi baslik="Arıza tanımları" aciklama="Kategorileri, konumları ve ekipmanları tesisinize göre düzenleyin." />
      <div className="space-y-6">
        <Kart id="konumlar">
          <KartBaslik>
            <KartAdi>Konumlar</KartAdi>
            <KartAciklama>Mağazalar, ortak alanlar ve teknik odalar. Mağazaya kiracısını bağlarsanız arıza masrafı otomatik o cariye yansıtılır.</KartAciklama>
          </KartBaslik>
          <KartIcerik className="space-y-4">
            {yaz && <KonumFormu key={konumDuz?.id ?? "yeni"} taban={t} cariler={cariler} v={konumDuz} />}
            {d.konumlar.length > 0 && (
              <Tablo>
                <TBaslik><TSatir><TB>Konum</TB><TB>Tür</TB><TB className="hidden md:table-cell">Kiracı</TB><TB /></TSatir></TBaslik>
                <TGovde>
                  {d.konumlar.map((x) => (
                    <TSatir key={x.id}>
                      <TH>{x.kat && <span className="text-muted-foreground">{x.kat} · </span>}{x.ad}</TH>
                      <TH>{KONUM_TURLERI[x.tur as keyof typeof KONUM_TURLERI] ?? x.tur}</TH>
                      <TH className="hidden md:table-cell">{x.cari ?? "—"}</TH>
                      <TH className="text-right">
                        {yaz && (
                          <span className="flex justify-end gap-1">
                            <Link href={`${t}/ariza/tanimlar?konum=${x.id}#konumlar`} className="px-2 text-sm underline">Düzenle</Link>
                            <OnayliIslem eylem={konumSilEylemi} gizliAlanlar={{ id: x.id }} tur="hayalet" onayMetni={`${x.ad} listeden kaldırılsın mı? Eski kayıtlar etkilenmez.`}>Kaldır</OnayliIslem>
                          </span>
                        )}
                      </TH>
                    </TSatir>
                  ))}
                </TGovde>
              </Tablo>
            )}
          </KartIcerik>
        </Kart>

        <Kart id="ekipmanlar">
          <KartBaslik>
            <KartAdi>Ekipmanlar</KartAdi>
            <KartAciklama>Asansör, yürüyen merdiven, jeneratör, chiller, yangın pompası… Bakım planları ekipmana bağlanır.</KartAciklama>
          </KartBaslik>
          <KartIcerik className="space-y-4">
            {yaz && <EkipmanFormu key={ekipmanDuz?.id ?? "yeni"} taban={t} konumlar={d.konumlar} kategoriler={d.kategoriler.filter((c) => c.aktif)} v={ekipmanDuz} />}
            {d.ekipmanlar.length > 0 && (
              <Tablo>
                <TBaslik><TSatir><TB>Ekipman</TB><TB className="hidden md:table-cell">Konum</TB><TB className="hidden lg:table-cell">Marka / model</TB><TB /></TSatir></TBaslik>
                <TGovde>
                  {d.ekipmanlar.map((x) => (
                    <TSatir key={x.id}>
                      <TH>{x.ad}{x.kod && <span className="block text-xs text-muted-foreground">{x.kod}</span>}</TH>
                      <TH className="hidden md:table-cell">{x.konum ?? "—"}</TH>
                      <TH className="hidden lg:table-cell">{[x.marka, x.model].filter(Boolean).join(" ") || "—"}</TH>
                      <TH className="text-right">
                        {yaz && (
                          <span className="flex justify-end gap-1">
                            <Link href={`${t}/ariza/tanimlar?ekipman=${x.id}#ekipmanlar`} className="px-2 text-sm underline">Düzenle</Link>
                            <OnayliIslem eylem={ekipmanSilEylemi} gizliAlanlar={{ id: x.id }} tur="hayalet" onayMetni={`${x.ad} listeden kaldırılsın mı?`}>Kaldır</OnayliIslem>
                          </span>
                        )}
                      </TH>
                    </TSatir>
                  ))}
                </TGovde>
              </Tablo>
            )}
          </KartIcerik>
        </Kart>

        <div className="grid gap-6 lg:grid-cols-2">
          <Kart>
            <KartBaslik>
              <KartAdi>Kategoriler</KartAdi>
              <KartAciklama>Kullanılmayanın işaretini kaldırın; eski kayıtlarda görünmeye devam eder.</KartAciklama>
            </KartBaslik>
            <KartIcerik className="space-y-2">
              {d.kategoriler.map((c) => (yaz ? <KategoriFormu key={c.id} v={c} /> : <p key={c.id} className="text-sm">{c.ad}</p>))}
              {yaz && <div className="border-t pt-3"><KategoriFormu /></div>}
            </KartIcerik>
          </Kart>
          <Kart>
            <KartBaslik>
              <KartAdi>Hedef çözüm süreleri (SLA)</KartAdi>
              <KartAciklama>Yeni kayıtlarda önceliğe göre hedef süre. Süre aşılınca atanan kişiye ve yöneticilere bildirim gider.</KartAciklama>
            </KartBaslik>
            <KartIcerik>{yaz ? <SlaFormu v={sla} /> : <p className="text-sm">Acil {sla.acil} sa · Yüksek {sla.yuksek} sa · Normal {sla.normal} sa · Düşük {sla.dusuk} sa</p>}</KartIcerik>
          </Kart>
        </div>
      </div>
    </>
  );
}
