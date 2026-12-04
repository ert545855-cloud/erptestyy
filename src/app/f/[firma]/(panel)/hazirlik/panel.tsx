"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Package, PackageCheck, Printer, ScanBarcode, Tag, Truck, X } from "lucide-react";
import { BarkodOkuyucu } from "@/components/barkod-okuyucu";
import { Dugme, Rozet } from "@/components/ui";
import { cn } from "@/lib/utils";
import { hazirlikEylemi, kargoEtiketEylemi, kargoIptalEylemi } from "./eylemler";

type Satir = { raf?:string|null;varyant?:string|null;resim?:string|null;urunId: string | null; ad: string; stokKodu: string | null; barkod: string | null; miktar: number };
type Siparis = {
  id: string;
  kanal: string;
  no: string | null;
  musteri: string | null;
  tarih: string | null;
  hazirlik: "bekliyor" | "toplandi" | "paketlendi" | "kargolandi";
  belgeTuru: string | null;
  kargoFirmasi: string | null;
  takipNo: string | null;
  kargoGonderiId: string | null;
  kargoEtiketUrl: string | null;
  kargoTakipUrl: string | null;
  etiketlenebilir: boolean;
  satirlar: Satir[];
};

const SEKMELER = [
  ["bekliyor", "Hazırlanacak"],
  ["toplandi", "Toplandı"],
  ["paketlendi", "Paketlendi"],
  ["kargolandi", "Kargolananlar"],
] as const;
const KARGOLAR = ["Yurtiçi Kargo", "Aras Kargo", "MNG Kargo", "Sürat Kargo", "PTT Kargo", "Trendyol Express", "HepsiJet", "Kolay Gelsin", "Diğer"];

/** Kısa uyarı sesi (tarayıcı izin verirse): doğru okutmada ince, yanlışta kalın */
function bip(dogru: boolean) {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    o.frequency.value = dogru ? 1200 : 220;
    o.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + (dogru ? 0.08 : 0.3));
  } catch {
    /* ses yok */
  }
}

export function HazirlikPaneli({
  siparisler,
  taban,
  yazabilir,
  kargo: kargoEnt,
}: {
  siparisler: Siparis[];
  taban: string;
  yazabilir: boolean;
  kargo: { bagli: boolean; test: boolean };
}) {
  const router = useRouter();
  const [sekme, setSekme] = useState<Siparis["hazirlik"]>("bekliyor");
  const [secili, setSecili] = useState<Set<string>>(new Set());
  const [paketlenen, setPaketlenen] = useState<string | null>(null);
  const [mesaj, setMesaj] = useState<{ ok: boolean; metin: string } | null>(null);
  const [bekliyor, baslat] = useTransition();
  const [kargo, setKargo] = useState({ firma: "", takip: "" });

  const liste = siparisler.filter((s) => s.hazirlik === sekme);
  const sayilar = Object.fromEntries(SEKMELER.map(([k]) => [k, siparisler.filter((s) => s.hazirlik === k).length]));
  const seciliListe = liste.filter((s) => secili.has(s.id));

  function gonder(idler: string[], yeni: Siparis["hazirlik"], ek: { faturala?: boolean; kargoFirmasi?: string; takipNo?: string } = {}) {
    const fd = new FormData();
    fd.set("idler", JSON.stringify(idler));
    fd.set("yeni", yeni);
    if (ek.faturala) fd.set("faturala", "on");
    if (ek.kargoFirmasi) fd.set("kargoFirmasi", ek.kargoFirmasi);
    if (ek.takipNo) fd.set("takipNo", ek.takipNo);
    baslat(async () => {
      const r = await hazirlikEylemi(null, fd);
      setMesaj({ ok: r.ok, metin: r.mesaj ?? (r.ok ? "Tamam" : "İşlem yapılamadı") });
      if (r.ok) {
        setSecili(new Set());
        setPaketlenen(null);
        router.refresh();
      }
    });
  }

  const etiketAdaylari = seciliListe.filter((s) => s.etiketlenebilir && !s.kargoGonderiId);

  function etiketAl() {
    baslat(async () => {
      const r = await kargoEtiketEylemi(etiketAdaylari.map((s) => s.id));
      setMesaj({ ok: r.ok, metin: r.mesaj ?? (r.ok ? "Tamam" : "Etiket alınamadı") });
      if (r.ok) {
        setSecili(new Set());
        router.refresh();
      }
    });
  }

  function etiketIptal(id: string) {
    if (!confirm("Kargo etiketi iptal edilsin mi?")) return;
    baslat(async () => {
      const r = await kargoIptalEylemi(id);
      setMesaj({ ok: r.ok, metin: r.mesaj ?? (r.ok ? "Etiket iptal edildi." : "İptal edilemedi") });
      if (r.ok) router.refresh();
    });
  }

  const paket = siparisler.find((s) => s.id === paketlenen) ?? null;

  return (
    <div className="space-y-4">
      {mesaj && (
        <div role="status" className={cn("flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-sm", mesaj.ok ? "border-success/40 bg-success/10" : "border-destructive/40 bg-destructive/10 text-destructive")}>
          {mesaj.metin}
          <button type="button" aria-label="Kapat" onClick={() => setMesaj(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="flex gap-1 overflow-x-auto border-b">
        {SEKMELER.map(([kod, ad]) => (
          <button
            key={kod}
            type="button"
            onClick={() => {
              setSekme(kod);
              setSecili(new Set());
            }}
            className={cn("whitespace-nowrap border-b-2 px-4 py-2 text-sm", sekme === kod ? "border-primary font-medium" : "border-transparent text-muted-foreground")}
          >
            {ad} <span className="ml-1 rounded-full bg-muted px-1.5 text-xs tabular-nums">{sayilar[kod]}</span>
          </button>
        ))}
      </div>

      {paket ? (
        <Paketleme
          siparis={paket}
          bekliyor={bekliyor}
          iptal={() => setPaketlenen(null)}
          tamam={(faturala) => gonder([paket.id], "paketlendi", { faturala })}
        />
      ) : (
        <>
          {yazabilir && liste.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={seciliListe.length === liste.length}
                  onChange={(e) => setSecili(e.target.checked ? new Set(liste.map((s) => s.id)) : new Set())}
                />
                Tümünü seç
              </label>
              <span className="text-sm text-muted-foreground">{seciliListe.length} seçili</span>
              <div className="ml-auto flex flex-wrap gap-2">
                <Link
                  href={`${taban}/toplama-listesi?idler=${(seciliListe.length ? seciliListe : liste).map((s) => s.id).join(",")}`}
                  target="_blank"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-sm hover:bg-muted"
                >
                  <Printer className="h-4 w-4" /> Toplama listesi
                </Link>
                {sekme === "bekliyor" && (
                  <Dugme boyut="kucuk" disabled={!seciliListe.length || bekliyor} onClick={() => gonder(seciliListe.map((s) => s.id), "toplandi")}>
                    <Check /> Toplandı
                  </Dugme>
                )}
                {kargoEnt.bagli && (sekme === "toplandi" || sekme === "paketlendi") && (
                  <Dugme
                    boyut="kucuk"
                    tur="ikincil"
                    disabled={!etiketAdaylari.length || bekliyor}
                    title={seciliListe.length && !etiketAdaylari.length ? "Seçili siparişlerin etiketi alınmış ya da pazaryeri kargosuyla gidiyor" : undefined}
                    onClick={etiketAl}
                  >
                    <Tag /> {bekliyor ? "Etiket alınıyor…" : `Kargo etiketi al${etiketAdaylari.length ? ` (${etiketAdaylari.length})` : ""}`}
                    {kargoEnt.test && <span className="ml-1 rounded bg-warning/30 px-1 text-[10px]">TEST</span>}
                  </Dugme>
                )}
                {sekme === "paketlendi" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select aria-label="Kargo firması" className="h-8 rounded-md border bg-background px-2 text-sm" value={kargo.firma} onChange={(e) => setKargo({ ...kargo, firma: e.target.value })}>
                      <option value="">Kargo firması…</option>
                      {KARGOLAR.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                    {seciliListe.length === 1 && (
                      <input
                        aria-label="Takip numarası"
                        placeholder="Takip no (isteğe bağlı)"
                        className="h-8 w-44 rounded-md border bg-background px-2 text-sm"
                        value={kargo.takip}
                        onChange={(e) => setKargo({ ...kargo, takip: e.target.value })}
                      />
                    )}
                    <Dugme
                      boyut="kucuk"
                      disabled={!seciliListe.length || !kargo.firma || bekliyor}
                      onClick={() => gonder(seciliListe.map((s) => s.id), "kargolandi", { kargoFirmasi: kargo.firma, takipNo: seciliListe.length === 1 ? kargo.takip : undefined })}
                    >
                      <Truck /> Kargoya verildi
                    </Dugme>
                  </div>
                )}
              </div>
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {liste.map((s) => {
              const adet = s.satirlar.reduce((t, x) => t + x.miktar, 0);
              return (
                <div key={s.id} className={cn("rounded-xl border bg-card p-4 text-sm transition", secili.has(s.id) && "border-primary ring-1 ring-primary/40")}>
                  <div className="flex items-start gap-3">
                    {yazabilir && (
                      <input
                        type="checkbox"
                        className="mt-1"
                        aria-label={`Sipariş ${s.no} seç`}
                        checked={secili.has(s.id)}
                        onChange={(e) => {
                          const y = new Set(secili);
                          if (e.target.checked) y.add(s.id);
                          else y.delete(s.id);
                          setSecili(y);
                        }}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">#{s.no}</span>
                        <Rozet tur="gri">{s.kanal}</Rozet>
                      </div>
                      <div className="truncate text-muted-foreground">{s.musteri ?? "—"}</div>
                      <ul className="mt-2 space-y-0.5">
                        {s.satirlar.slice(0, 4).map((x, i) => (
                          <li key={i} className="flex justify-between gap-2">
                            <span className="truncate">{x.ad}</span>
                            <span className="shrink-0 tabular-nums">× {x.miktar.toLocaleString("tr-TR")}</span>
                          </li>
                        ))}
                        {s.satirlar.length > 4 && <li className="text-xs text-muted-foreground">+{s.satirlar.length - 4} kalem daha</li>}
                      </ul>
                      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>
                          {adet.toLocaleString("tr-TR")} adet{s.tarih ? ` · ${new Date(s.tarih).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}
                          {s.kargoFirmasi ? ` · ${s.kargoFirmasi}${s.takipNo ? ` ${s.takipNo}` : ""}` : ""}
                        </span>
                        {(s.kargoEtiketUrl || s.kargoTakipUrl) && (
                          <span className="flex items-center gap-2">
                            {s.kargoEtiketUrl && (
                              <a href={s.kargoEtiketUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-primary underline">
                                <Printer className="h-3 w-3" /> Etiket
                              </a>
                            )}
                            {s.kargoTakipUrl && (
                              <a href={s.kargoTakipUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline">
                                <ExternalLink className="h-3 w-3" /> Takip
                              </a>
                            )}
                            {yazabilir && s.kargoGonderiId && sekme !== "kargolandi" && (
                              <button type="button" className="underline" onClick={() => etiketIptal(s.id)}>
                                İptal
                              </button>
                            )}
                          </span>
                        )}
                        {yazabilir && (sekme === "bekliyor" || sekme === "toplandi") && (
                          <Dugme boyut="kucuk" tur="cerceve" onClick={() => setPaketlenen(s.id)}>
                            <ScanBarcode /> Paketle
                          </Dugme>
                        )}
                        {yazabilir && sekme !== "bekliyor" && sekme !== "kargolandi" && (
                          <button type="button" className="underline" onClick={() => gonder([s.id], sekme === "paketlendi" ? "toplandi" : "bekliyor")}>
                            Geri al
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {liste.length === 0 && (
            <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              <Package className="mx-auto mb-2 h-8 w-8 opacity-50" />
              Bu aşamada sipariş yok.
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Barkod okutarak paketleme: her ürün doğru adette okutulunca paket kapanır */
function Paketleme({ siparis, bekliyor, iptal, tamam }: { siparis: Siparis; bekliyor: boolean; iptal: () => void; tamam: (faturala: boolean) => void }) {
  const [okunan, setOkunan] = useState<number[]>(() => siparis.satirlar.map(() => 0));
  const [kod, setKod] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [faturala, setFaturala] = useState(siparis.belgeTuru !== "fatura");
  const girdi = useRef<HTMLInputElement>(null);
  const bitti = useMemo(() => siparis.satirlar.every((x, i) => okunan[i]! >= x.miktar), [okunan, siparis.satirlar]);
  useEffect(() => girdi.current?.focus(), []);

  function okut(deger:string) {
    const k = deger.trim().toLocaleLowerCase("tr");
    setKod("");
    if (!k) return;
    const i = siparis.satirlar.findIndex((x, j) => okunan[j]! < x.miktar && [x.barkod, x.stokKodu].some((v) => v?.toLocaleLowerCase("tr") === k));
    if (i < 0) {
      const fazla = siparis.satirlar.some((x) => [x.barkod, x.stokKodu].some((v) => v?.toLocaleLowerCase("tr") === k));
      setHata(fazla ? "Bu üründen yeterince okutuldu." : `"${deger}" bu siparişte yok.`);
      bip(false);
      return;
    }
    setHata(null);
    bip(true);
    setOkunan((o) => o.map((v, j) => (j === i ? v + 1 : v)));
  }

  return (
    <div className="space-y-4 rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-lg font-semibold">Paketle · #{siparis.no}</div>
          <div className="text-sm text-muted-foreground">
            {siparis.kanal} · {siparis.musteri}
          </div>
        </div>
        <Dugme tur="hayalet" boyut="kucuk" onClick={iptal}>
          <X /> Vazgeç
        </Dugme>
      </div>
      <form onSubmit={e=>{e.preventDefault();okut(kod)}} className="flex gap-2">
        <input
          ref={girdi}
          value={kod}
          onChange={(e) => setKod(e.target.value)}
          placeholder="Barkodu okutun ya da stok kodunu yazıp Enter'a basın"
          aria-label="Barkod"
          autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-md border bg-background px-3 text-base"
        />
        <Dugme type="submit" tur="cerceve">
          <ScanBarcode /> Okut
        </Dugme>
      </form>
      {hata && <p className="text-sm text-destructive">{hata}</p>}
      <ul className="divide-y rounded-lg border">
        {siparis.satirlar.map((x, i) => {
          const tam = okunan[i]! >= x.miktar;
          return (
            <li key={i} className={cn("flex items-center justify-between gap-3 px-3 py-2 text-sm", tam && "bg-success/10")}>
              {x.resim&&<img src={x.resim} alt="" className="h-12 w-12 rounded-lg object-cover"/>}<div className="min-w-0 flex-1"><div className="text-xs">{[x.raf&&"Raf "+x.raf,x.varyant].filter(Boolean).join(" · ")}</div>
                <div className="truncate font-medium">{x.ad}</div>
                <div className="text-xs text-muted-foreground">{[x.stokKodu, x.barkod].filter(Boolean).join(" · ") || "Barkodsuz: elle onaylayın"}</div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="tabular-nums">
                  {okunan[i]} / {x.miktar}
                </span>
                {!tam && (
                  <button type="button" className="text-xs underline" onClick={() => setOkunan((o) => o.map((v, j) => (j === i ? x.miktar : v)))}>
                    Elle onayla
                  </button>
                )}
                {tam && <Check className="h-4 w-4 text-success" />}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-1 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-2"><BarkodOkuyucu etiket="Barkod okut" onOku={okut}/>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={faturala} onChange={(e) => setFaturala(e.target.checked)} disabled={siparis.belgeTuru === "fatura"} />
          {siparis.belgeTuru === "fatura" ? "Fatura zaten kesildi" : "Paketlenince faturala (stok düşer)"}
        </label>
        <Dugme disabled={!bitti || bekliyor} onClick={() => tamam(faturala)}>
          <PackageCheck /> {bekliyor ? "Kaydediliyor…" : "Paketi tamamla"}
        </Dugme>
      </div>
    </div>
  );
}
