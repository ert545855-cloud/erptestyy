"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import type { z } from "zod";
import { kayitSemasi } from "@/modules/kayit/sema";
import { sluglastir } from "@/lib/utils";
import { Alan, Dugme, Girdi, Uyari } from "@/components/ui";
import { altAlanKontrol, kayitOl } from "./eylemler";

type Form = z.input<typeof kayitSemasi>;

export function KayitFormu({ kokAlan, yolModu, baslangicAdi, taslakli, davet }: { davet?: string; taslakli: boolean; kokAlan: string; yolModu: boolean; baslangicAdi?: string }) {
  const [mesaj, setMesaj] = useState<{ ok: boolean; metin: string } | null>(null);
  const [bekliyor, baslat] = useTransition();
  const [altDurum, setAltDurum] = useState<{ musait: boolean; mesaj?: string } | null>(null);
  const [altElle, setAltElle] = useState(false);

  const f = useForm<Form, unknown, z.output<typeof kayitSemasi>>({
    resolver: zodResolver(kayitSemasi),
    defaultValues: { firmaAdi: baslangicAdi ?? "", altAlanAdi: "", adSoyad: "", eposta: "", telefon: "", sifre: "" },
    mode: "onTouched",
  });
  const firmaAdi = f.watch("firmaAdi");
  const altAlan = f.watch("altAlanAdi");

  useEffect(() => {
    if (!altElle) f.setValue("altAlanAdi", sluglastir(firmaAdi ?? ""), { shouldValidate: false });
  }, [firmaAdi, altElle, f]);

  useEffect(() => {
    if (!altAlan || altAlan.length < 3) return setAltDurum(null);
    const t = setTimeout(() => altAlanKontrol(altAlan).then(setAltDurum), 400);
    return () => clearTimeout(t);
  }, [altAlan]);

  const gonder = f.handleSubmit(() =>
    baslat(async () => {
      setMesaj(null);
      let taslak;
      if (taslakli) {
        try { taslak = JSON.parse(sessionStorage.getItem("dukian-vitrin") || "null"); } catch {}
        if (!taslak) { setMesaj({ok:false,metin:"Taslak bu sekmede bulunamadı. Kendi ürününle dene sayfasına dönüp tekrar kaydet."}); return; }
      }
      const r = await kayitOl({...f.getValues(), davet, taslak:taslak || undefined});
      if (r.ok && r.veri) {
        setMesaj({ ok: true, metin: r.mesaj ?? "Tamam" });
        if(taslakli) sessionStorage.removeItem("dukian-vitrin");
        window.location.href = r.veri.yonlendir;
        return;
      }
      setMesaj({ ok: false, metin: r.mesaj ?? "Kayıt başarısız" });
      for (const [alan, h] of Object.entries(r.hatalar ?? {})) {
        f.setError(alan as keyof Form, { message: h[0] });
      }
    }),
  );

  const e = f.formState.errors;
  return (
    <form onSubmit={gonder} className="space-y-4" noValidate>
      {davet && <p className="rounded-lg border p-3">Bir aylık ücretsiz deneme için davetin gönderildiği e-posta adresini kullanın.</p>}
      {taslakli && <p className="rounded-lg border p-3">Kayıtla birlikte fotoğrafın, ürünün ve fiyatın mağazana taslak olarak kaydedilir.</p>}
      {mesaj && <Uyari tur={mesaj.ok ? "basari" : "hata"}>{mesaj.metin}</Uyari>}
      <Alan etiket="Firma veya mağaza adı" ad="firmaAdi" hata={e.firmaAdi?.message}>
        <Girdi id="firmaAdi" autoComplete="organization" {...f.register("firmaAdi")} aria-invalid={!!e.firmaAdi} />
      </Alan>
      <Alan
        etiket="Firma adresiniz"
        ad="altAlanAdi"
        hata={e.altAlanAdi?.message ?? (altDurum && !altDurum.musait ? altDurum.mesaj : undefined)}
      >
        <div className="flex items-center rounded-md border border-input focus-within:ring-2 focus-within:ring-ring">
          {yolModu && <span className="pl-3 text-sm text-muted-foreground">{kokAlan}/f/</span>}
          <input
            id="altAlanAdi"
            className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none"
            {...f.register("altAlanAdi", { onChange: () => setAltElle(true) })}
            aria-invalid={!!e.altAlanAdi}
          />
          {!yolModu && <span className="pr-3 text-sm text-muted-foreground">.{kokAlan}</span>}
          {altDurum?.musait && <CheckCircle2 className="mr-2 h-4 w-4 text-success" />}
          {altDurum && !altDurum.musait && <XCircle className="mr-2 h-4 w-4 text-destructive" />}
        </div>
      </Alan>
      <div className="grid gap-4 sm:grid-cols-2">
        <Alan etiket="Yetkili ad soyad" ad="adSoyad" hata={e.adSoyad?.message}>
          <Girdi id="adSoyad" autoComplete="name" {...f.register("adSoyad")} />
        </Alan>
        <Alan etiket="Telefon" ad="telefon" hata={e.telefon?.message}>
          <Girdi id="telefon" type="tel" inputMode="tel" placeholder="05xx xxx xx xx" autoComplete="tel" {...f.register("telefon")} />
        </Alan>
      </div>
      <Alan etiket="E-posta" ad="eposta" hata={e.eposta?.message}>
        <Girdi id="eposta" type="email" autoComplete="email" {...f.register("eposta")} />
      </Alan>
      <Alan
        etiket="Şifre"
        ad="sifre"
        hata={e.sifre?.message}
        aciklama="En az 8 karakter; harf ve rakam içermeli. Bu e-postayla hesabınız varsa mevcut şifrenizi girin."
      >
        <Girdi id="sifre" type="password" autoComplete="new-password" {...f.register("sifre")} />
      </Alan>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" {...f.register("kvkk")} />
        <span>
          <Link href="/kvkk" target="_blank" className="text-primary underline">KVKK Aydınlatma Metni</Link>&apos;ni okudum, kişisel
          verilerimin işlenmesine açık rıza veriyorum.
          {e.kvkk && <span className="block text-xs text-destructive">{e.kvkk.message}</span>}
        </span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" {...f.register("kosullar")} />
        <span>
          <Link href="/kosullar" target="_blank" className="text-primary underline">Kullanım Koşulları</Link>&apos;nı kabul ediyorum.
          {e.kosullar && <span className="block text-xs text-destructive">{e.kosullar.message}</span>}
        </span>
      </label>
      <Dugme type="submit" className="w-full" boyut="buyuk" disabled={bekliyor}>
        {bekliyor && <Loader2 className="animate-spin" />}
        {bekliyor ? "Hesabın kuruluyor…" : "Hesabımı oluştur"}
      </Dugme>
      <p className="text-center text-sm text-muted-foreground">
        Zaten hesabınız var mı? <Link href="/giris" className="text-primary">Giriş yapın</Link>
      </p>
    </form>
  );
}
