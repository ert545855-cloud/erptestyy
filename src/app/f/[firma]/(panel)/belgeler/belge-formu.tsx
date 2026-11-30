"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { Plus, Trash2, Loader2 } from "lucide-react";
import { Alan, Dugme, Girdi, MetinAlani, Secim, Uyari } from "@/components/ui";
import { BarkodOkuyucu } from "@/components/barkod-okuyucu";
import { bolYuvarla, kdvHaricFiyat, kurusaCevir, satirHesapla, tutarYazi } from "@/lib/para";
import { belgeKaydetEylemi } from "./eylemler";

type Urun = {
  id: string;
  ad: string;
  stokKodu: string;
  barkod: string | null;
  satisFiyatiKurus: number;
  alisFiyatiKurus: number;
  kdvDahil: boolean;
  kdvOrani: number;
  birim: string;
};
type Satir = { urunId: string; aciklama: string; miktar: string; birim: string; birimFiyat: string; iskontoYuzde: string; kdvOrani: string };
type Form = {
  id?: string;
  tur: string;
  yon: string;
  cariId: string;
  depoId: string;
  tarih: string;
  vadeTarihi: string;
  notlar: string;
  kdvDahilFiyat: boolean;
  satirlar: Satir[];
};

function guvenliKurus(s: string): number {
  try {
    return kurusaCevir(s);
  } catch {
    return 0;
  }
}
function guvenliMiktarBin(s: string): number {
  const n = Number(String(s).replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 1000) : 0;
}

export function BelgeFormu({
  taban,
  varsayilan,
  cariler,
  urunler,
  depolar,
  kdvOranlari,
}: {
  taban: string;
  varsayilan: Form;
  cariler: { id: string; unvan: string; vadeGun: number }[];
  urunler: Urun[];
  depolar: { id: string; ad: string }[];
  kdvOranlari: number[];
}) {
  const router = useRouter();
  const [mesaj, setMesaj] = useState<{ ok: boolean; metin: string; hatalar?: string[] } | null>(null);
  const [bekliyor, baslat] = useTransition();
  const f = useForm<Form>({ defaultValues: varsayilan });
  const { fields, append, remove, update } = useFieldArray({ control: f.control, name: "satirlar" });
  const satirlar = f.watch("satirlar");
  const kdvDahil = f.watch("kdvDahilFiyat");
  const urunHarita = useMemo(() => new Map(urunler.map((u) => [`${u.stokKodu} — ${u.ad}`, u])), [urunler]);

  const toplamlar = useMemo(() => {
    let ara = 0, isk = 0, kdv = 0;
    for (const s of satirlar) {
      const fiyat = guvenliKurus(s.birimFiyat);
      const oran = Number(s.kdvOrani) || 0;
      const net = kdvDahil ? kdvHaricFiyat(fiyat, oran) : fiyat;
      const h = satirHesapla({ miktarBin: guvenliMiktarBin(s.miktar), birimFiyatKurus: net, iskontoX100: Math.round((Number(String(s.iskontoYuzde).replace(",", ".")) || 0) * 100), kdvOrani: oran });
      ara += h.brutKurus; isk += h.iskontoKurus; kdv += h.kdvKurus;
    }
    return { ara, isk, kdv, genel: ara - isk + kdv };
  }, [satirlar, kdvDahil]);

  function urunFiyati(u: Urun): string {
    const yon = f.getValues("yon");
    let fiyat = yon === "alis" ? u.alisFiyatiKurus : u.satisFiyatiKurus;
    const urunDahil = yon === "satis" && u.kdvDahil;
    if (urunDahil && !kdvDahil) fiyat = kdvHaricFiyat(fiyat, u.kdvOrani);
    if (!urunDahil && kdvDahil) fiyat = bolYuvarla(fiyat * (100 + u.kdvOrani), 100);
    return tutarYazi(fiyat);
  }

  function urunSec(i: number, etiket: string) {
    const u = urunHarita.get(etiket);
    if (!u) {
      update(i, { ...f.getValues(`satirlar.${i}`), aciklama: etiket, urunId: "" });
      return;
    }
    update(i, { ...f.getValues(`satirlar.${i}`), urunId: u.id, aciklama: u.ad, birim: u.birim, birimFiyat: urunFiyati(u), kdvOrani: String(u.kdvOrani) });
  }

  function barkodEkle(kod: string) {
    const u = urunler.find((x) => x.barkod === kod || x.stokKodu === kod);
    if (!u) {
      setMesaj({ ok: false, metin: `Barkod bulunamadı: ${kod}` });
      return;
    }
    const mevcut = f.getValues("satirlar").findIndex((s) => s.urunId === u.id);
    if (mevcut >= 0) {
      const s = f.getValues(`satirlar.${mevcut}`);
      update(mevcut, { ...s, miktar: String((Number(s.miktar.replace(",", ".")) || 0) + 1) });
    } else {
      append({ urunId: u.id, aciklama: u.ad, miktar: "1", birim: u.birim, birimFiyat: urunFiyati(u), iskontoYuzde: "0", kdvOrani: String(u.kdvOrani) });
    }
  }

  const gonder = f.handleSubmit((v) =>
    baslat(async () => {
      setMesaj(null);
      const r = await belgeKaydetEylemi({ ...v, satirlar: v.satirlar.filter((s) => s.aciklama.trim()) });
      if (r.ok && r.veri) {
        router.push(`${taban}/belgeler/${r.veri.id}`);
        return;
      }
      setMesaj({ ok: false, metin: r.mesaj ?? "Kaydedilemedi", hatalar: Object.entries(r.hatalar ?? {}).map(([k, h]) => `${k.replace(/^satirlar\.(\d+)\./, (_, n) => `Satır ${Number(n) + 1}: `)} ${h[0]}`) });
    }),
  );

  return (
    <form onSubmit={gonder} className="space-y-6" noValidate>
      {mesaj && (
        <Uyari tur={mesaj.ok ? "basari" : "hata"}>
          {mesaj.metin}
          {mesaj.hatalar && mesaj.hatalar.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-xs">{mesaj.hatalar.map((h) => <li key={h}>{h}</li>)}</ul>
          )}
        </Uyari>
      )}
      <datalist id="urun-listesi">
        {urunler.map((u) => <option key={u.id} value={`${u.stokKodu} — ${u.ad}`} />)}
      </datalist>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Alan etiket="Cari" className="sm:col-span-2">
          <Secim {...f.register("cariId")}>
            <option value="">Cari seçin…</option>
            {cariler.map((c) => <option key={c.id} value={c.id}>{c.unvan}</option>)}
          </Secim>
        </Alan>
        <Alan etiket="Tarih">
          <Girdi placeholder="GG.AA.YYYY" {...f.register("tarih")} />
        </Alan>
        <Alan etiket="Vade tarihi" aciklama="Boşsa cari vadesi uygulanır">
          <Girdi placeholder="GG.AA.YYYY" {...f.register("vadeTarihi")} />
        </Alan>
        {depolar.length > 1 && (
          <Alan etiket="Depo">
            <Secim {...f.register("depoId")}>
              {depolar.map((d) => <option key={d.id} value={d.id}>{d.ad}</option>)}
            </Secim>
          </Alan>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...f.register("kdvDahilFiyat")} /> Birim fiyatlar KDV dahil
        </label>
        <BarkodOkuyucu etiket="Barkodla ürün ekle" onOku={barkodEkle} />
      </div>

      <div className="space-y-3">
        {fields.map((alan, i) => (
          <div key={alan.id} className="grid grid-cols-12 gap-2 rounded-lg border p-3">
            <div className="col-span-12 md:col-span-4">
              <Girdi list="urun-listesi" placeholder="Ürün ara veya açıklama yazın" defaultValue={alan.aciklama} onBlur={(e) => urunSec(i, e.target.value)} aria-label="Ürün / açıklama" />
            </div>
            <div className="col-span-4 md:col-span-1">
              <Girdi inputMode="decimal" placeholder="Miktar" {...f.register(`satirlar.${i}.miktar`)} aria-label="Miktar" />
            </div>
            <div className="col-span-4 md:col-span-1">
              <Girdi placeholder="Birim" {...f.register(`satirlar.${i}.birim`)} aria-label="Birim" />
            </div>
            <div className="col-span-4 md:col-span-2">
              <Girdi inputMode="decimal" placeholder="Birim fiyat" {...f.register(`satirlar.${i}.birimFiyat`)} aria-label="Birim fiyat" />
            </div>
            <div className="col-span-4 md:col-span-1">
              <Girdi inputMode="decimal" placeholder="İsk %" {...f.register(`satirlar.${i}.iskontoYuzde`)} aria-label="İskonto yüzdesi" />
            </div>
            <div className="col-span-4 md:col-span-1">
              <Secim {...f.register(`satirlar.${i}.kdvOrani`)} aria-label="KDV oranı">
                {kdvOranlari.map((o) => <option key={o} value={String(o)}>%{o}</option>)}
              </Secim>
            </div>
            <div className="col-span-3 flex items-center justify-end text-sm tabular-nums md:col-span-1">
              {tutarYazi(
                satirHesapla({
                  miktarBin: guvenliMiktarBin(satirlar[i]?.miktar ?? "0"),
                  birimFiyatKurus: kdvDahil ? kdvHaricFiyat(guvenliKurus(satirlar[i]?.birimFiyat ?? "0"), Number(satirlar[i]?.kdvOrani) || 0) : guvenliKurus(satirlar[i]?.birimFiyat ?? "0"),
                  iskontoX100: Math.round((Number(String(satirlar[i]?.iskontoYuzde ?? "0").replace(",", ".")) || 0) * 100),
                  kdvOrani: Number(satirlar[i]?.kdvOrani) || 0,
                }).tutarKurus,
              )}
            </div>
            <div className="col-span-1 flex items-center justify-end">
              <Dugme type="button" tur="hayalet" boyut="ikon" onClick={() => remove(i)} aria-label="Satırı sil">
                <Trash2 />
              </Dugme>
            </div>
          </div>
        ))}
        <Dugme
          type="button"
          tur="cerceve"
          boyut="kucuk"
          onClick={() => append({ urunId: "", aciklama: "", miktar: "1", birim: "ADET", birimFiyat: "0,00", iskontoYuzde: "0", kdvOrani: String(kdvOranlari.at(-1) ?? 20) })}
        >
          <Plus /> Satır ekle
        </Dugme>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row lg:justify-between">
        <Alan etiket="Notlar" className="flex-1 lg:max-w-md">
          <MetinAlani rows={3} {...f.register("notlar")} />
        </Alan>
        <dl className="w-full space-y-1 text-sm lg:w-72">
          <div className="flex justify-between"><dt>Ara toplam</dt><dd className="tabular-nums">{tutarYazi(toplamlar.ara)} ₺</dd></div>
          {toplamlar.isk > 0 && <div className="flex justify-between"><dt>İskonto</dt><dd className="tabular-nums">-{tutarYazi(toplamlar.isk)} ₺</dd></div>}
          <div className="flex justify-between"><dt>KDV</dt><dd className="tabular-nums">{tutarYazi(toplamlar.kdv)} ₺</dd></div>
          <div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Genel toplam</dt><dd className="tabular-nums">{tutarYazi(toplamlar.genel)} ₺</dd></div>
        </dl>
      </div>

      <Dugme type="submit" disabled={bekliyor}>
        {bekliyor && <Loader2 className="animate-spin" />} Taslak olarak kaydet
      </Dugme>
    </form>
  );
}
