import Link from "next/link";
import { izinVar, kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { arizaListesi, arizaOzeti, secenekler } from "@/modules/ariza/servis";
import { ONCELIKLER } from "@/modules/ariza/sema";
import { BosDurum, Dugme, DugmeBaglanti, Girdi, Istatistik, Sayfalama, SayfaBasligi, Secim, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { tarihSaatYazi, tarihYazi } from "@/lib/tarih";
import { DurumRozet, OncelikRozet, SlaYazisi } from "./ortak";

export const metadata = { title: "Arıza ve iş emirleri" };

type Q = { grup?: string; atanan?: string; kategori?: string; konum?: string; oncelik?: string; tur?: string; q?: string; sayfa?: string };

const SEKMELER = [
  { ad: "Açık", q: {} },
  { ad: "Bana atanan", q: { atanan: "ben" } },
  { ad: "Atanmamış", q: { atanan: "yok" } },
  { ad: "Çözülen / kapanan", q: { grup: "kapali" } },
  { ad: "Tümü", q: { grup: "tumu" } },
] as const;

export default async function Arizalar({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<Q> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ariza");
  const s = await searchParams;
  const t = k.taban;
  const [l, o, sec] = await kiraciOku(k, (tx) =>
    Promise.all([arizaListesi(tx, k.kullanici.id, { ...s, sayfa: Number(s.sayfa ?? 1) }), arizaOzeti(tx, k.kullanici.id), secenekler(tx)]),
  );
  const aktifSekme = SEKMELER.findIndex((x) => (x.q as Q).grup === s.grup && (x.q as Q).atanan === s.atanan);
  const qs = (ek: Q) => {
    const p = new URLSearchParams(Object.entries({ ...s, sayfa: undefined, ...ek }).filter(([, v]) => v) as [string, string][]);
    return `${t}/ariza${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <SayfaBasligi baslik="Arıza ve iş emirleri" aciklama={`${l.toplam} kayıt`}>
        {izinVar(k, "ariza", "duzenle") && <DugmeBaglanti href={`${t}/ariza/tanimlar`} tur="cerceve" boyut="kucuk">Tanımlar</DugmeBaglanti>}
        {izinVar(k, "ariza", "olustur") && !k.saltOkunur && <DugmeBaglanti href={`${t}/ariza/yeni`} boyut="kucuk">Yeni arıza kaydı</DugmeBaglanti>}
      </SayfaBasligi>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Açık kayıt" deger={String(o.acik)} alt={`${o.atanmamis} atanmamış`} href={`${t}/ariza`} />
        <Istatistik etiket="Süresi aşılan" deger={String(o.slaAsan)} alt="Hedef çözüm süresi geçti" />
        <Istatistik etiket="Bana atanan" deger={String(o.bana)} href={`${t}/ariza?atanan=ben`} />
        <Istatistik etiket="Bugünkü bakım" deger={String(o.bugunBakim)} alt={`Bu ay ${o.buAyCozulen} kayıt çözüldü`} href={`${t}/ariza?tur=bakim`} />
      </div>

      <nav className="mb-3 flex flex-wrap gap-1 border-b">
        {SEKMELER.map((x, i) => (
          <Link
            key={x.ad}
            href={`${t}/ariza${Object.keys(x.q).length ? `?${new URLSearchParams(x.q as Record<string, string>)}` : ""}`}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${i === (aktifSekme < 0 ? -1 : aktifSekme) ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {x.ad}
          </Link>
        ))}
      </nav>

      <form className="mb-4 flex flex-wrap gap-2">
        {s.grup && <input type="hidden" name="grup" value={s.grup} />}
        {s.atanan && <input type="hidden" name="atanan" value={s.atanan} />}
        <Girdi name="q" defaultValue={s.q} placeholder="No, başlık, bildiren…" className="max-w-56" />
        <Secim name="kategori" defaultValue={s.kategori ?? ""} className="max-w-48">
          <option value="">Tüm kategoriler</option>
          {sec.kategoriler.map((c) => <option key={c.id} value={c.id}>{c.ad}</option>)}
        </Secim>
        <Secim name="konum" defaultValue={s.konum ?? ""} className="max-w-48">
          <option value="">Tüm konumlar</option>
          {sec.konumlar.map((c) => <option key={c.id} value={c.id}>{c.kat ? `${c.kat} · ` : ""}{c.ad}</option>)}
        </Secim>
        <Secim name="oncelik" defaultValue={s.oncelik ?? ""} className="max-w-36">
          <option value="">Tüm öncelikler</option>
          {Object.entries(ONCELIKLER).map(([kod, ad]) => <option key={kod} value={kod}>{ad}</option>)}
        </Secim>
        <Secim name="tur" defaultValue={s.tur ?? ""} className="max-w-36">
          <option value="">Arıza + bakım</option>
          <option value="ariza">Yalnız arıza</option>
          <option value="bakim">Yalnız bakım</option>
        </Secim>
        <Dugme type="submit" tur="ikincil">Filtrele</Dugme>
      </form>

      {l.satirlar.length === 0 ? (
        <BosDurum baslik="Kayıt yok" aciklama={o.acik === 0 && !s.grup ? "Açık arıza ya da bakım iş emri bulunmuyor." : "Filtreye uyan kayıt bulunamadı."}>
          {izinVar(k, "ariza", "olustur") && !k.saltOkunur && <DugmeBaglanti href={`${t}/ariza/yeni`}>Yeni arıza kaydı</DugmeBaglanti>}
        </BosDurum>
      ) : (
        <>
          <Tablo>
            <TBaslik>
              <TSatir>
                <TB>Kayıt</TB>
                <TB className="hidden md:table-cell">Konum</TB>
                <TB>Durum</TB>
                <TB className="hidden lg:table-cell">Atanan</TB>
                <TB className="hidden sm:table-cell text-right">Süre</TB>
              </TSatir>
            </TBaslik>
            <TGovde>
              {l.satirlar.map((a) => (
                <TSatir key={a.id}>
                  <TH>
                    <Link href={`${t}/ariza/${a.id}`} className="font-medium hover:underline">{a.baslik}</Link>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      {a.no}
                      {a.tur === "bakim" && <span className="rounded bg-muted px-1">Bakım{a.planlananTarih ? ` · ${tarihYazi(a.planlananTarih)}` : ""}</span>}
                      {a.kategori && <span>· {a.kategori}</span>}
                    </span>
                  </TH>
                  <TH className="hidden md:table-cell text-sm">{a.konum ? `${a.kat ? `${a.kat} · ` : ""}${a.konum}` : "—"}</TH>
                  <TH>
                    <span className="flex flex-wrap gap-1"><OncelikRozet o={a.oncelik} /><DurumRozet d={a.durum} /></span>
                  </TH>
                  <TH className="hidden lg:table-cell text-sm">{a.atanan ?? <span className="text-muted-foreground">Atanmadı</span>}</TH>
                  <TH className="hidden sm:table-cell text-right">
                    <SlaYazisi hedef={a.slaHedefAt} durum={a.durum} />
                    <span className="block text-xs text-muted-foreground">{tarihSaatYazi(a.createdAt)}</span>
                  </TH>
                </TSatir>
              ))}
            </TGovde>
          </Tablo>
          <Sayfalama sayfa={l.sayfa} toplam={l.toplam} boyut={l.boyut} href={(p) => `${qs({})}${qs({}).includes("?") ? "&" : "?"}sayfa=${p}`} />
        </>
      )}
    </>
  );
}
