"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Loader2 } from "lucide-react";
import { urunSemasi } from "@/modules/stok/sema";
import { Alan, Dugme, Girdi, MetinAlani, Secim, Uyari } from "@/components/ui";
import { BarkodOkuyucu } from "@/components/barkod-okuyucu";
import { urunKaydetEylemi } from "./eylemler";

type Form = z.input<typeof urunSemasi>;

export function UrunFormu({
  taban,
  varsayilan,
  birimler,
  kdvOranlari,
  kategoriler,
  saltOkunur,
}: {
  taban: string;
  varsayilan?: Partial<Form>;
  birimler: { id: string; ad: string; kisaltma: string }[];
  kdvOranlari: { id: string; ad: string; oran: number; varsayilan: boolean }[];
  kategoriler: { id: string; ad: string }[];
  saltOkunur?: boolean;
}) {
  const router = useRouter();
  const [mesaj, setMesaj] = useState<{ ok: boolean; metin: string } | null>(null);
  const [bekliyor, baslat] = useTransition();
  const f = useForm<Form, unknown, z.output<typeof urunSemasi>>({
    resolver: zodResolver(urunSemasi),
    defaultValues: {
      ad: "",
      stokKodu: "",
      barkod: "",
      kategoriId: "",
      birimId: birimler[0]?.id ?? "",
      kdvOraniId: kdvOranlari.find((k) => k.varsayilan)?.id ?? kdvOranlari[0]?.id ?? "",
      alisFiyati: "0,00",
      satisFiyati: "0,00",
      kdvDahil: true,
      kritikStok: "0",
      gorselUrl: "",
      aciklama: "",
      ...varsayilan,
    },
  });
  const e = f.formState.errors;

  // Doğrulama istemcide yapılır, sunucuya HAM değerler gönderilir (sunucu yeniden doğrular)
  const gonder = f.handleSubmit(() =>
    baslat(async () => {
      const r = await urunKaydetEylemi(f.getValues());
      setMesaj({ ok: r.ok, metin: r.mesaj ?? "" });
      for (const [alan, h] of Object.entries(r.hatalar ?? {})) f.setError(alan as keyof Form, { message: h[0] });
      if (r.ok && r.veri) {
        if (!varsayilan?.id) router.push(`${taban}/urunler/${r.veri.id}`);
        else router.refresh();
      }
    }),
  );

  return (
    <form onSubmit={gonder} className="space-y-5" noValidate>
      {mesaj?.metin && <Uyari tur={mesaj.ok ? "basari" : "hata"}>{mesaj.metin}</Uyari>}
      <fieldset disabled={saltOkunur} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Alan etiket="Ürün adı" ad="ad" hata={e.ad?.message} className="sm:col-span-2">
            <Girdi id="ad" {...f.register("ad")} />
          </Alan>
          <Alan etiket="Stok kodu" ad="stokKodu" hata={e.stokKodu?.message}>
            <Girdi id="stokKodu" placeholder="Boş bırakırsanız otomatik verilir" {...f.register("stokKodu")} />
          </Alan>
          <Alan etiket="Raf konumu" ad="raf"><Girdi id="raf" maxLength={100} {...f.register("raf")}/></Alan>
          <Alan etiket="Varyant (renk, beden)" ad="varyant"><Girdi id="varyant" maxLength={150} {...f.register("varyant")}/></Alan>
          <Alan etiket="Barkod" ad="barkod" hata={e.barkod?.message}>
            <div className="flex gap-2">
              <Girdi id="barkod" inputMode="numeric" {...f.register("barkod")} />
              <BarkodOkuyucu etiket="Okut" onOku={(kod) => f.setValue("barkod", kod, { shouldDirty: true })} />
            </div>
          </Alan>
          <Alan etiket="Kategori" ad="kategoriId">
            <Secim id="kategoriId" {...f.register("kategoriId")}>
              <option value="">— Kategorisiz —</option>
              {kategoriler.map((k) => (
                <option key={k.id} value={k.id}>{k.ad}</option>
              ))}
            </Secim>
          </Alan>
          <Alan etiket="Birim" ad="birimId" hata={e.birimId?.message}>
            <Secim id="birimId" {...f.register("birimId")}>
              {birimler.map((b) => (
                <option key={b.id} value={b.id}>{b.ad} ({b.kisaltma})</option>
              ))}
            </Secim>
          </Alan>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <Alan etiket="Alış fiyatı (₺, KDV hariç)" ad="alisFiyati" hata={e.alisFiyati?.message}>
            <Girdi id="alisFiyati" inputMode="decimal" {...f.register("alisFiyati")} />
          </Alan>
          <Alan etiket="Satış fiyatı (₺)" ad="satisFiyati" hata={e.satisFiyati?.message}>
            <Girdi id="satisFiyati" inputMode="decimal" {...f.register("satisFiyati")} />
          </Alan>
          <Alan etiket="KDV oranı" ad="kdvOraniId" hata={e.kdvOraniId?.message}>
            <Secim id="kdvOraniId" {...f.register("kdvOraniId")}>
              {kdvOranlari.map((k) => (
                <option key={k.id} value={k.id}>{k.ad}</option>
              ))}
            </Secim>
          </Alan>
          <Alan etiket="Kritik stok" ad="kritikStok" hata={e.kritikStok?.message}>
            <Girdi id="kritikStok" inputMode="decimal" {...f.register("kritikStok")} />
          </Alan>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...f.register("kdvDahil")} /> Satış fiyatı KDV dahil
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Alan etiket="Görsel adresi (URL)" ad="gorselUrl" hata={e.gorselUrl?.message}>
            <Girdi id="gorselUrl" type="url" placeholder="https://…" {...f.register("gorselUrl")} />
          </Alan>
          <Alan etiket="Açıklama" ad="aciklama">
            <MetinAlani id="aciklama" rows={2} {...f.register("aciklama")} />
          </Alan>
        </div>
        <Dugme type="submit" disabled={bekliyor}>
          {bekliyor && <Loader2 className="animate-spin" />} Kaydet
        </Dugme>
      </fieldset>
    </form>
  );
}
