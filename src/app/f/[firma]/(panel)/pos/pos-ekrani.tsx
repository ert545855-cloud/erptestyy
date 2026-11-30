"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Minus, Plus, Trash2, Search, CheckCircle2, WifiOff, RefreshCw } from "lucide-react";
import { Dugme, Girdi, Kart, Secim, Uyari } from "@/components/ui";
import { BarkodOkuyucu } from "@/components/barkod-okuyucu";
import { bolYuvarla, kurusaCevir, tl, tutarYazi } from "@/lib/para";
import { posAraEylemi, posKatalogEylemi, posSatisEylemi } from "../belgeler/eylemler";

type Bulunan = { id: string; ad: string; stokKodu: string; barkod: string | null; satisFiyatiKurus: number; kdvDahil: boolean; kdvOrani: number };
type SepetSatiri = { urunId: string; ad: string; fiyatKurus: number; miktar: number };

const posFiyati = (u: Bulunan) => (u.kdvDahil ? u.satisFiyatiKurus : bolYuvarla(u.satisFiyatiKurus * (100 + u.kdvOrani), 100));

/* ---------------- İnternetsiz satış: tarayıcıda katalog ve bekleyen satış kuyruğu ---------------- */
type PosIstegi = {
  cariId?: string;
  depoId: string;
  kasaHesapId: string;
  odemeYontemi: "nakit" | "kredi_karti" | "havale";
  alinan?: string;
  sepet: { urunId: string; miktar: string; fiyatKurus: number; iskontoYuzde: number }[];
  istemciAnahtari: string;
  satisZamani: string;
};
type Bekleyen = { istek: PosIstegi; toplamKurus: number; hata?: string };
const oku = <T,>(anahtar: string, varsayilan: T): T => {
  try {
    const v = localStorage.getItem(anahtar);
    return v ? (JSON.parse(v) as T) : varsayilan;
  } catch {
    return varsayilan;
  }
};
const yaz = (anahtar: string, v: unknown) => {
  try {
    localStorage.setItem(anahtar, JSON.stringify(v));
  } catch {
    /* depolama dolu ya da kapalı */
  }
};
/** Ağ hatası mı (sunucu yanıt vermedi) yoksa iş hatası mı (sunucu reddetti)? */
const agHatasi = (e: unknown) => e instanceof TypeError || /fetch|network|failed|load/i.test(String((e as Error)?.message ?? ""));
const yerelAra = (liste: Bulunan[], q: string) => {
  const s = q.trim().toLocaleLowerCase("tr");
  if (!s) return [];
  const tam = liste.filter((u) => u.barkod === q.trim() || u.stokKodu.toLocaleLowerCase("tr") === s);
  if (tam.length) return tam;
  return liste.filter((u) => u.ad.toLocaleLowerCase("tr").includes(s) || u.stokKodu.toLocaleLowerCase("tr").includes(s)).slice(0, 20);
};

export function PosEkrani({
  firma,
  taban,
  depolar,
  hesaplar,
  cariler,
}: {
  firma: string;
  taban: string;
  depolar: { id: string; ad: string }[];
  hesaplar: { id: string; ad: string; tip: string }[];
  cariler: { id: string; unvan: string }[];
}) {
  const [q, setQ] = useState("");
  const [sonuclar, setSonuclar] = useState<Bulunan[]>([]);
  const [sepet, setSepet] = useState<SepetSatiri[]>([]);
  const [yontem, setYontem] = useState<"nakit" | "kredi_karti" | "havale">("nakit");
  const [depo, setDepo] = useState(depolar[0]?.id ?? "");
  const [hesap, setHesap] = useState(hesaplar.find((h) => h.tip === "kasa")?.id ?? hesaplar[0]?.id ?? "");
  const [cari, setCari] = useState("");
  const [alinan, setAlinan] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [son, setSon] = useState<{ belgeId: string; belgeNo: string; toplamKurus: number; paraUstuKurus: number } | null>(null);
  const [bekliyor, baslat] = useTransition();
  const arama = useRef<HTMLInputElement>(null);
  const KATALOG = `pos-katalog:${firma}`;
  const KUYRUK = `pos-kuyruk:${firma}`;
  const [cevrimici, setCevrimici] = useState(true);
  const [katalog, setKatalog] = useState<Bulunan[]>([]);
  const [kuyruk, setKuyruk] = useState<Bekleyen[]>([]);
  const [gonderiliyor, setGonderiliyor] = useState(false);

  // Katalog: açılışta tarayıcıdakini kullan, bağlantı varsa 10 dakikada bir tazele
  useEffect(() => {
    setCevrimici(navigator.onLine);
    setKatalog(oku<{ urunler: Bulunan[] }>(KATALOG, { urunler: [] }).urunler);
    setKuyruk(oku<Bekleyen[]>(KUYRUK, []));
    const tazele = () => {
      if (!navigator.onLine) return;
      posKatalogEylemi()
        .then((u) => {
          setKatalog(u as Bulunan[]);
          yaz(KATALOG, { zaman: Date.now(), urunler: u });
        })
        .catch(() => undefined);
    };
    tazele();
    const t = setInterval(tazele, 10 * 60_000);
    const ac = () => setCevrimici(true);
    const kapa = () => setCevrimici(false);
    window.addEventListener("online", ac);
    window.addEventListener("offline", kapa);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", ac);
      window.removeEventListener("offline", kapa);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kuyrukYaz = (k: Bekleyen[]) => {
    setKuyruk(k);
    yaz(KUYRUK, k);
  };

  // Bağlantı gelince bekleyen satışları sırayla gönder (aynı anahtar iki kez yazılmaz)
  const kuyruguGonder = async () => {
    if (gonderiliyor || !navigator.onLine) return;
    const liste = oku<Bekleyen[]>(KUYRUK, []);
    if (!liste.some((x) => !x.hata)) return;
    setGonderiliyor(true);
    const kalan: Bekleyen[] = [];
    for (let i = 0; i < liste.length; i++) {
      const b = liste[i]!;
      if (b.hata) {
        kalan.push(b);
        continue;
      }
      try {
        const r = await posSatisEylemi(b.istek);
        if (!r.ok) kalan.push({ ...b, hata: r.mesaj ?? Object.values(r.hatalar ?? {})[0]?.[0] ?? "Sunucu satışı reddetti" });
      } catch (e) {
        if (agHatasi(e)) {
          // Bağlantı yine koptu: bu ve sonrakiler sırayla bekler
          kalan.push(...liste.slice(i));
          break;
        }
        kalan.push(b);
      }
    }
    // Gönderim sırasında yeni eklenen satışlar korunur
    const simdiki = oku<Bekleyen[]>(KUYRUK, []);
    const tekil = [...new Map([...kalan, ...simdiki.filter((x) => !liste.some((y) => y.istek.istemciAnahtari === x.istek.istemciAnahtari))].map((x) => [x.istek.istemciAnahtari, x])).values()];
    kuyrukYaz(tekil);
    setGonderiliyor(false);
  };
  useEffect(() => {
    if (!cevrimici) return;
    void kuyruguGonder();
    const t = setInterval(() => void kuyruguGonder(), 30_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cevrimici]);

  useEffect(() => {
    if (q.trim().length < 2) return setSonuclar([]);
    const t = setTimeout(() => {
      if (!navigator.onLine) return setSonuclar(yerelAra(katalog, q));
      posAraEylemi(q)
        .then((r) => setSonuclar(r as Bulunan[]))
        .catch(() => setSonuclar(yerelAra(katalog, q)));
    }, 250);
    return () => clearTimeout(t);
  }, [q, katalog]);

  useEffect(() => {
    if (yontem === "kredi_karti") setHesap(hesaplar.find((h) => h.tip === "pos")?.id ?? hesap);
    if (yontem === "havale") setHesap(hesaplar.find((h) => h.tip === "banka")?.id ?? hesap);
    if (yontem === "nakit") setHesap(hesaplar.find((h) => h.tip === "kasa")?.id ?? hesap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yontem]);

  function ekle(u: Bulunan) {
    setSon(null);
    setSepet((s) => {
      const i = s.findIndex((x) => x.urunId === u.id);
      if (i >= 0) return s.map((x, j) => (j === i ? { ...x, miktar: x.miktar + 1 } : x));
      return [...s, { urunId: u.id, ad: u.ad, fiyatKurus: posFiyati(u), miktar: 1 }];
    });
    setQ("");
    setSonuclar([]);
    arama.current?.focus();
  }

  async function barkodla(kod: string) {
    const r = navigator.onLine ? await (posAraEylemi(kod) as Promise<Bulunan[]>).catch(() => yerelAra(katalog, kod)) : yerelAra(katalog, kod);
    const tam = r.find((x) => x.barkod === kod || x.stokKodu === kod);
    if (tam) ekle(tam);
    else setHata(`Ürün bulunamadı: ${kod}`);
  }

  const toplam = useMemo(() => sepet.reduce((a, s) => a + Math.round(s.fiyatKurus * s.miktar), 0), [sepet]);
  let alinanKurus = 0;
  try {
    alinanKurus = alinan ? kurusaCevir(alinan) : 0;
  } catch {
    alinanKurus = 0;
  }

  function tamamla() {
    setHata(null);
    const istek: PosIstegi = {
      cariId: cari || undefined,
      depoId: depo,
      kasaHesapId: hesap,
      odemeYontemi: yontem,
      alinan: alinan || undefined,
      sepet: sepet.map((s) => ({ urunId: s.urunId, miktar: String(s.miktar), fiyatKurus: s.fiyatKurus, iskontoYuzde: 0 })),
      istemciAnahtari: crypto.randomUUID(),
      satisZamani: new Date().toISOString(),
    };
    const sepetiBosalt = () => {
      setSepet([]);
      setAlinan("");
      setCari("");
    };
    const kuyrugaAl = () => {
      kuyrukYaz([...oku<Bekleyen[]>(KUYRUK, []), { istek, toplamKurus: toplam }]);
      setSon({ belgeId: "", belgeNo: "Çevrimdışı kaydedildi", toplamKurus: toplam, paraUstuKurus: alinanKurus > toplam ? alinanKurus - toplam : 0 });
      sepetiBosalt();
    };
    if (!navigator.onLine) return kuyrugaAl();
    baslat(async () => {
      try {
        const r = await posSatisEylemi(istek);
        if (r.ok && r.veri) {
          setSon(r.veri);
          sepetiBosalt();
        } else setHata(r.mesaj ?? Object.values(r.hatalar ?? {})[0]?.[0] ?? "Satış tamamlanamadı");
      } catch (e) {
        if (agHatasi(e)) kuyrugaAl();
        else setHata("Satış tamamlanamadı");
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Girdi
              ref={arama}
              autoFocus
              className="pl-9"
              placeholder="Barkod okutun veya ürün adı yazın…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (sonuclar[0]) ekle(sonuclar[0]);
                  else if (q.trim()) await barkodla(q.trim());
                }
              }}
            />
          </div>
          <BarkodOkuyucu etiket="Kamera" onOku={barkodla} />
        </div>
        {sonuclar.length > 0 && (
          <Kart className="divide-y">
            {sonuclar.map((u) => (
              <button key={u.id} type="button" onClick={() => ekle(u)} className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-accent">
                <span>
                  <span className="font-medium">{u.ad}</span>
                  <span className="block text-xs text-muted-foreground">{u.stokKodu} {u.barkod && `· ${u.barkod}`}</span>
                </span>
                <span className="tabular-nums">{tl(posFiyati(u))}</span>
              </button>
            ))}
          </Kart>
        )}
        {(!cevrimici || kuyruk.length > 0) && (
          <Uyari tur={kuyruk.some((x) => x.hata) ? "hata" : "uyari"}>
            <div className="flex flex-wrap items-center gap-3">
              {!cevrimici && (
                <span className="flex items-center gap-1.5">
                  <WifiOff className="h-4 w-4" /> İnternet yok — satışa devam edebilirsiniz ({katalog.length} ürün tarayıcıda).
                </span>
              )}
              {kuyruk.length > 0 && (
                <span>
                  <b>{kuyruk.filter((x) => !x.hata).length}</b> satış gönderilmeyi bekliyor ({tl(kuyruk.reduce((t, x) => t + x.toplamKurus, 0))})
                  {kuyruk.some((x) => x.hata) && <> · {kuyruk.filter((x) => x.hata).length} satış reddedildi: {kuyruk.find((x) => x.hata)?.hata}</>}
                </span>
              )}
              {cevrimici && kuyruk.some((x) => !x.hata) && (
                <Dugme tur="cerceve" boyut="kucuk" disabled={gonderiliyor} onClick={() => void kuyruguGonder()}>
                  <RefreshCw className={gonderiliyor ? "animate-spin" : ""} /> Şimdi gönder
                </Dugme>
              )}
              {kuyruk.some((x) => x.hata) && (
                <Dugme tur="hayalet" boyut="kucuk" onClick={() => kuyrukYaz(kuyruk.filter((x) => !x.hata))}>
                  Reddedilenleri temizle
                </Dugme>
              )}
            </div>
          </Uyari>
        )}
        {hata && <Uyari tur="hata">{hata}</Uyari>}
        {son && (
          <Uyari tur="basari">
            <div className="flex flex-wrap items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-success" />
              <span>
                Satış tamamlandı: <b>{son.belgeNo}</b> · {tl(son.toplamKurus)}
                {son.paraUstuKurus > 0 && <> · Para üstü: <b>{tl(son.paraUstuKurus)}</b></>}
              </span>
              {son.belgeId && (
                <>
                  <a href={`/api/pdf/belge/${son.belgeId}?firma=${firma}`} target="_blank" className="text-primary underline">Fiş/Fatura PDF</a>
                  <Link href={`${taban}/belgeler/${son.belgeId}`} className="text-primary underline">Belgeyi aç</Link>
                </>
              )}
            </div>
          </Uyari>
        )}
        <Kart>
          {sepet.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">Sepet boş</p>
          ) : (
            <ul className="divide-y">
              {sepet.map((s, i) => (
                <li key={s.urunId} className="flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.ad}</span>
                    <span className="text-xs text-muted-foreground">{tl(s.fiyatKurus)}</span>
                  </span>
                  <Dugme tur="cerceve" boyut="ikon" aria-label="Azalt" onClick={() => setSepet((x) => x.map((y, j) => (j === i ? { ...y, miktar: Math.max(1, y.miktar - 1) } : y)))}>
                    <Minus />
                  </Dugme>
                  <span className="w-8 text-center tabular-nums">{s.miktar}</span>
                  <Dugme tur="cerceve" boyut="ikon" aria-label="Arttır" onClick={() => setSepet((x) => x.map((y, j) => (j === i ? { ...y, miktar: y.miktar + 1 } : y)))}>
                    <Plus />
                  </Dugme>
                  <span className="w-24 text-right font-medium tabular-nums">{tutarYazi(Math.round(s.fiyatKurus * s.miktar))}</span>
                  <Dugme tur="hayalet" boyut="ikon" aria-label="Kaldır" onClick={() => setSepet((x) => x.filter((_, j) => j !== i))}>
                    <Trash2 />
                  </Dugme>
                </li>
              ))}
            </ul>
          )}
        </Kart>
      </div>

      <Kart className="h-fit space-y-4 p-5 lg:col-span-2 lg:sticky lg:top-6">
        <div className="text-center">
          <p className="text-sm text-muted-foreground">Toplam (KDV dahil)</p>
          <p className="text-4xl font-bold tabular-nums">{tl(toplam)}</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(["nakit", "kredi_karti", "havale"] as const).map((y) => (
            <Dugme key={y} type="button" tur={yontem === y ? "ana" : "cerceve"} onClick={() => setYontem(y)}>
              {{ nakit: "Nakit", kredi_karti: "Kart", havale: "Havale" }[y]}
            </Dugme>
          ))}
        </div>
        {yontem === "nakit" && (
          <div>
            <Girdi inputMode="decimal" placeholder="Alınan nakit (para üstü için)" value={alinan} onChange={(e) => setAlinan(e.target.value)} />
            {alinanKurus > toplam && <p className="mt-1 text-sm">Para üstü: <b>{tl(alinanKurus - toplam)}</b></p>}
          </div>
        )}
        <Secim value={hesap} onChange={(e) => setHesap(e.target.value)} aria-label="Kasa/banka hesabı">
          {hesaplar.map((h) => <option key={h.id} value={h.id}>{h.ad}</option>)}
        </Secim>
        {depolar.length > 1 && (
          <Secim value={depo} onChange={(e) => setDepo(e.target.value)} aria-label="Depo">
            {depolar.map((d) => <option key={d.id} value={d.id}>{d.ad}</option>)}
          </Secim>
        )}
        <Secim value={cari} onChange={(e) => setCari(e.target.value)} aria-label="Müşteri">
          <option value="">Perakende müşteri</option>
          {cariler.map((c) => <option key={c.id} value={c.id}>{c.unvan}</option>)}
        </Secim>
        <Dugme type="button" boyut="buyuk" className="w-full" disabled={sepet.length === 0 || bekliyor || !hesap} onClick={tamamla}>
          {bekliyor ? "İşleniyor…" : "Ödemeyi al"}
        </Dugme>
      </Kart>
    </div>
  );
}
