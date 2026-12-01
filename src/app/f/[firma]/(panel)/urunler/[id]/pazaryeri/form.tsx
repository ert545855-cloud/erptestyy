"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search, Send, Sparkles } from "lucide-react";
import { Alan, Dugme, Girdi, Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, MetinAlani, Rozet, Secim, Uyari } from "@/components/ui";
import type { KategoriOzelligi, Secenek } from "@/modules/eticaret/listeleme";
import { icerikOnerEylemi, kategoriAraEylemi, listelemeGonderEylemi, markaAraEylemi, ozelliklerEylemi } from "./eylemler";

export type Magaza = { id: string; ad: string; platform: string; markaListesi: boolean; ekAlanlar: { ad: string; etiket: string; ipucu?: string }[] };
export type Kayit = {
  magazaId: string;
  kategoriId: string;
  kategoriAdi: string | null;
  markaId: string | null;
  markaAdi: string | null;
  baslik: string;
  aciklama: string;
  ozellikler: { id: string; ad: string; degerId?: string | null; deger?: string | null }[];
  ek: Record<string, string>;
};
type Secim_ = { degerId?: string | null; deger?: string | null };
const PAZARYERI: Record<string, string> = { trendyol: "Trendyol", hepsiburada: "Hepsiburada", n11: "N11" };

function useGecikmeli<T>(deger: T, ms = 350) {
  const [d, setD] = useState(deger);
  useEffect(() => {
    const t = setTimeout(() => setD(deger), ms);
    return () => clearTimeout(t);
  }, [deger, ms]);
  return d;
}

export function ListelemeFormu({
  urun,
  magazalar,
  kayitlar,
  yapayZeka,
}: {
  urun: { id: string; ad: string; aciklama: string | null; satisTl: number; gorsel: string | null; barkod: string };
  magazalar: Magaza[];
  kayitlar: Kayit[];
  yapayZeka: boolean;
}) {
  const router = useRouter();
  const [magazaId, setMagazaId] = useState(magazalar[0]?.id ?? "");
  const magaza = magazalar.find((m) => m.id === magazaId);
  const [kategori, setKategori] = useState<Secenek | null>(null);
  const [kategoriAranan, setKategoriAranan] = useState("");
  const [kategoriSonuc, setKategoriSonuc] = useState<Secenek[]>([]);
  const [ozellikler, setOzellikler] = useState<KategoriOzelligi[]>([]);
  const [secimler, setSecimler] = useState<Record<string, Secim_>>({});
  const [marka, setMarka] = useState<Secenek | null>(null);
  const [markaAranan, setMarkaAranan] = useState("");
  const [markaSonuc, setMarkaSonuc] = useState<Secenek[]>([]);
  const [baslik, setBaslik] = useState(urun.ad);
  const [aciklama, setAciklama] = useState(urun.aciklama ?? "");
  const [fiyat, setFiyat] = useState(String(urun.satisTl));
  const [listeFiyati, setListeFiyati] = useState("");
  const [desi, setDesi] = useState("1");
  const [hazirlik, setHazirlik] = useState("2");
  const [ek, setEk] = useState<Record<string, string>>({});
  const [mesaj, setMesaj] = useState<{ tur: "basari" | "hata"; metin: string } | null>(null);
  const [ozellikYukleniyor, setOzellikYukleniyor] = useState(false);
  const [bekliyor, baslat] = useTransition();
  const [oneriBekliyor, oneriBaslat] = useTransition();
  const ilk = useRef(true);

  const kategoriQ = useGecikmeli(kategoriAranan);
  const markaQ = useGecikmeli(markaAranan);

  // Mağaza değişince kayıtlı içerik varsa yüklenir
  useEffect(() => {
    const k = kayitlar.find((x) => x.magazaId === magazaId);
    setMesaj(null);
    if (k) {
      setKategori({ id: k.kategoriId, ad: k.kategoriAdi ?? k.kategoriId });
      setMarka(k.markaId ? { id: k.markaId, ad: k.markaAdi ?? k.markaId } : null);
      setMarkaAranan(k.markaAdi ?? "");
      setBaslik(k.baslik);
      setAciklama(k.aciklama);
      setEk(k.ek);
      setSecimler(Object.fromEntries(k.ozellikler.map((o) => [o.id, { degerId: o.degerId, deger: o.deger }])));
    } else if (!ilk.current) {
      setKategori(null);
      setOzellikler([]);
      setSecimler({});
      setMarka(null);
      setMarkaAranan("");
    }
    ilk.current = false;
  }, [magazaId, kayitlar]);

  useEffect(() => {
    if (!magazaId || kategoriQ.trim().length < 2 || kategoriQ === kategori?.ad) {
      setKategoriSonuc([]);
      return;
    }
    let iptal = false;
    kategoriAraEylemi(magazaId, kategoriQ).then((r) => {
      if (iptal) return;
      if (r.ok) setKategoriSonuc(r.veri);
      else setMesaj({ tur: "hata", metin: r.mesaj });
    });
    return () => {
      iptal = true;
    };
  }, [kategoriQ, magazaId, kategori?.ad]);

  useEffect(() => {
    if (!magazaId || !magaza?.markaListesi || markaQ.trim().length < 2 || markaQ === marka?.ad) {
      setMarkaSonuc([]);
      return;
    }
    let iptal = false;
    markaAraEylemi(magazaId, markaQ).then((r) => {
      if (!iptal && r.ok) setMarkaSonuc(r.veri);
    });
    return () => {
      iptal = true;
    };
  }, [markaQ, magazaId, magaza?.markaListesi, marka?.ad]);

  useEffect(() => {
    if (!magazaId || !kategori) return;
    let iptal = false;
    setOzellikYukleniyor(true);
    ozelliklerEylemi(magazaId, kategori.id).then((r) => {
      if (iptal) return;
      setOzellikYukleniyor(false);
      if (r.ok) setOzellikler(r.veri);
      else setMesaj({ tur: "hata", metin: r.mesaj });
    });
    return () => {
      iptal = true;
    };
  }, [magazaId, kategori]);

  const eksikZorunlu = useMemo(() => ozellikler.filter((o) => o.zorunlu && !(secimler[o.id]?.degerId || secimler[o.id]?.deger?.trim())), [ozellikler, secimler]);

  function ozellikDegistir(o: KategoriOzelligi, metin: string) {
    const bul = o.degerler?.find((d) => d.ad.toLocaleLowerCase("tr-TR") === metin.trim().toLocaleLowerCase("tr-TR"));
    setSecimler((s) => ({ ...s, [o.id]: bul ? { degerId: bul.id, deger: bul.ad } : { degerId: null, deger: metin } }));
  }

  function oner() {
    if (!kategori) return;
    setMesaj(null);
    oneriBaslat(async () => {
      const r = await icerikOnerEylemi(urun.id, {
        pazaryeri: PAZARYERI[magaza?.platform ?? ""] ?? magaza?.ad ?? "",
        kategori: kategori.ad,
        marka: marka?.ad || markaAranan || undefined,
        ozellikler: ozellikler.map((o) => ({ id: o.id, ad: o.ad, zorunlu: o.zorunlu, secenekler: o.degerler && o.degerler.length <= 120 ? o.degerler.map((d) => d.ad) : undefined })),
      });
      if (!r.ok) {
        setMesaj({ tur: "hata", metin: r.mesaj });
        return;
      }
      setBaslik(r.veri.baslik);
      setAciklama(r.veri.aciklama);
      setSecimler((s) => {
        const yeni = { ...s };
        for (const o of ozellikler) {
          const d = r.veri.ozellikler[o.ad];
          if (!d || yeni[o.id]?.degerId || yeni[o.id]?.deger) continue;
          const bul = o.degerler?.find((x) => x.ad === d);
          if (bul) yeni[o.id] = { degerId: bul.id, deger: bul.ad };
          else if (o.serbest) yeni[o.id] = { degerId: null, deger: d };
        }
        return yeni;
      });
      setMesaj({ tur: "basari", metin: "Öneriler dolduruldu; kontrol edip gönderin." });
    });
  }

  function gonder() {
    if (!kategori || !magaza) return;
    setMesaj(null);
    baslat(async () => {
      const r = await listelemeGonderEylemi(urun.id, {
        magazaId,
        kategoriId: kategori.id,
        kategoriAdi: kategori.ad,
        markaId: marka?.id ?? "",
        markaAdi: magaza.markaListesi ? (marka?.ad ?? "") : markaAranan,
        baslik,
        aciklama,
        ozellikler: ozellikler
          .filter((o) => secimler[o.id]?.degerId || secimler[o.id]?.deger?.trim())
          .map((o) => ({ id: o.id, ad: o.ad, degerId: secimler[o.id]!.degerId ?? null, deger: secimler[o.id]!.deger ?? null })),
        satisFiyati: fiyat.replace(",", "."),
        listeFiyati: listeFiyati ? listeFiyati.replace(",", ".") : undefined,
        desi: desi.replace(",", "."),
        hazirlikGun: hazirlik,
        ek,
      });
      setMesaj(r.ok ? { tur: "basari", metin: r.veri } : { tur: "hata", metin: r.mesaj });
      if (r.ok) router.refresh();
    });
  }

  if (magazalar.length === 0)
    return (
      <Uyari tur="uyari">
        Ürün oluşturmayı destekleyen bağlı pazaryeri yok. Önce E-ticaret sayfasından Trendyol, Hepsiburada ya da N11 mağazanızı bağlayın.
      </Uyari>
    );

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Kart>
          <KartBaslik>
            <KartAdi>1. Pazaryeri ve kategori</KartAdi>
          </KartBaslik>
          <KartIcerik className="space-y-4">
            <Alan etiket="Pazaryeri">
              <Secim value={magazaId} onChange={(e) => setMagazaId(e.target.value)}>
                {magazalar.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.ad} ({PAZARYERI[m.platform] ?? m.platform})
                  </option>
                ))}
              </Secim>
            </Alan>
            <Alan etiket="Kategori">
              {kategori ? (
                <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                  <span>{kategori.ad}</span>
                  <button
                    type="button"
                    className="text-primary underline"
                    onClick={() => {
                      setKategori(null);
                      setOzellikler([]);
                      setKategoriAranan("");
                    }}
                  >
                    Değiştir
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Girdi className="pl-9" placeholder="Kategori arayın (ör. kadın elbise, bluetooth kulaklık)" value={kategoriAranan} onChange={(e) => setKategoriAranan(e.target.value)} />
                  {kategoriSonuc.length > 0 && (
                    <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border bg-popover p-1 text-sm shadow-lg">
                      {kategoriSonuc.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            className="w-full rounded px-2 py-1.5 text-left hover:bg-accent"
                            onClick={() => {
                              setKategori(c);
                              setKategoriAranan(c.ad);
                              setKategoriSonuc([]);
                              setSecimler({});
                            }}
                          >
                            {c.ad}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </Alan>
            <Alan etiket={magaza?.markaListesi ? "Marka (listeden seçin)" : "Marka"}>
              <div className="relative">
                <Girdi
                  placeholder="Marka adı"
                  value={markaAranan}
                  onChange={(e) => {
                    setMarkaAranan(e.target.value);
                    setMarka(null);
                  }}
                />
                {marka && <span className="absolute right-3 top-2.5 text-xs text-success">✓ seçildi</span>}
                {markaSonuc.length > 0 && !marka && (
                  <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover p-1 text-sm shadow-lg">
                    {markaSonuc.map((m) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          className="w-full rounded px-2 py-1.5 text-left hover:bg-accent"
                          onClick={() => {
                            setMarka(m);
                            setMarkaAranan(m.ad);
                            setMarkaSonuc([]);
                          }}
                        >
                          {m.ad}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Alan>
            {magaza?.ekAlanlar.map((a) => (
              <Alan key={a.ad} etiket={a.etiket}>
                <Girdi placeholder={a.ipucu} value={ek[a.ad] ?? ""} onChange={(e) => setEk((s) => ({ ...s, [a.ad]: e.target.value }))} />
              </Alan>
            ))}
          </KartIcerik>
        </Kart>

        {kategori && (
          <Kart>
            <KartBaslik>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <KartAdi>2. Başlık, açıklama ve özellikler</KartAdi>
                  <KartAciklama>Yıldızlı özellikler zorunludur; diğerleri ürününüzün filtrelerde görünmesini sağlar.</KartAciklama>
                </div>
                {yapayZeka && (
                  <Dugme type="button" tur="ikincil" boyut="kucuk" disabled={oneriBekliyor || ozellikYukleniyor} onClick={oner}>
                    {oneriBekliyor ? <Loader2 className="animate-spin" /> : <Sparkles />} Yapay zekâ ile doldur
                  </Dugme>
                )}
              </div>
            </KartBaslik>
            <KartIcerik className="space-y-4">
              <Alan etiket={`Başlık (${baslik.length}/100)`}>
                <Girdi value={baslik} maxLength={200} onChange={(e) => setBaslik(e.target.value)} />
              </Alan>
              <Alan etiket="Açıklama">
                <MetinAlani rows={7} value={aciklama} onChange={(e) => setAciklama(e.target.value)} />
              </Alan>
              {ozellikYukleniyor ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Kategori özellikleri yükleniyor…
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {ozellikler.map((o) => {
                    const s = secimler[o.id];
                    const deger = s?.deger ?? (s?.degerId ? (o.degerler?.find((d) => d.id === s.degerId)?.ad ?? "") : "");
                    const listeId = `oz-${o.id}`;
                    return (
                      <Alan key={o.id} etiket={`${o.ad}${o.zorunlu ? " *" : ""}${o.varyant ? " (varyant)" : ""}`}>
                        {o.degerler && o.degerler.length > 0 && o.degerler.length <= 40 && !o.serbest ? (
                          <Secim value={s?.degerId ?? ""} onChange={(e) => setSecimler((x) => ({ ...x, [o.id]: { degerId: e.target.value || null, deger: o.degerler!.find((d) => d.id === e.target.value)?.ad ?? null } }))}>
                            <option value="">Seçin</option>
                            {o.degerler.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.ad}
                              </option>
                            ))}
                          </Secim>
                        ) : (
                          <>
                            <Girdi list={o.degerler?.length ? listeId : undefined} value={deger} placeholder={o.degerler?.length ? "Yazıp listeden seçin" : "Değer"} onChange={(e) => ozellikDegistir(o, e.target.value)} />
                            {o.degerler?.length ? (
                              <datalist id={listeId}>
                                {o.degerler.map((d) => (
                                  <option key={d.id} value={d.ad} />
                                ))}
                              </datalist>
                            ) : null}
                            {o.degerler?.length && !o.serbest && s?.deger && !s.degerId ? <p className="mt-1 text-xs text-destructive">Listeden bir değer seçin.</p> : null}
                          </>
                        )}
                      </Alan>
                    );
                  })}
                </div>
              )}
            </KartIcerik>
          </Kart>
        )}
      </div>

      <div className="space-y-6">
        <Kart>
          <KartBaslik>
            <KartAdi>3. Fiyat ve gönderim</KartAdi>
            <KartAciklama>Stok, KDV ve barkod ({urun.barkod}) ERP&apos;den alınır; sonradan stok ve fiyat kendiliğinden eşitlenir.</KartAciklama>
          </KartBaslik>
          <KartIcerik className="space-y-3">
            {urun.gorsel ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={urun.gorsel} alt="" className="h-32 w-32 rounded-md border object-cover" />
            ) : (
              <Uyari tur="uyari">Ürünün görseli yok; pazaryeri görsel ister. Ürün sayfasından görsel adresi ekleyin.</Uyari>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Alan etiket="Satış fiyatı (KDV dahil, TL)">
                <Girdi inputMode="decimal" value={fiyat} onChange={(e) => setFiyat(e.target.value)} />
              </Alan>
              <Alan etiket="Liste fiyatı (üstü çizili)">
                <Girdi inputMode="decimal" placeholder="isteğe bağlı" value={listeFiyati} onChange={(e) => setListeFiyati(e.target.value)} />
              </Alan>
              <Alan etiket="Desi / kg">
                <Girdi inputMode="decimal" value={desi} onChange={(e) => setDesi(e.target.value)} />
              </Alan>
              <Alan etiket="Kargoya verme (gün)">
                <Girdi inputMode="numeric" value={hazirlik} onChange={(e) => setHazirlik(e.target.value)} />
              </Alan>
            </div>
            {eksikZorunlu.length > 0 && kategori && !ozellikYukleniyor && (
              <p className="text-xs text-muted-foreground">Eksik zorunlu: {eksikZorunlu.map((o) => o.ad).join(", ")}</p>
            )}
            {mesaj && <Uyari tur={mesaj.tur}>{mesaj.metin}</Uyari>}
            <Dugme type="button" className="w-full" disabled={!kategori || bekliyor || ozellikYukleniyor} onClick={gonder}>
              {bekliyor ? <Loader2 className="animate-spin" /> : <Send />} {PAZARYERI[magaza?.platform ?? ""] ?? "Pazaryeri"}&apos;na gönder
            </Dugme>
            {kayitlar.some((k) => k.magazaId === magazaId) && (
              <p className="text-center text-xs text-muted-foreground">
                <Rozet tur="gri">Bu mağazaya daha önce gönderildi</Rozet> Tekrar göndermek bilgileri günceller.
              </p>
            )}
          </KartIcerik>
        </Kart>
      </div>
    </div>
  );
}
