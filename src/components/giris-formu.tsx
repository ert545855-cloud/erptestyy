"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Building2, ChevronRight, Eye, EyeOff, ArrowRight } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Alan, Dugme, Girdi, Uyari } from "@/components/ui";

const sema = z.object({
  eposta: z.string().trim().email("Geçerli bir e-posta girin"),
  sifre: z.string().min(1, "Şifrenizi girin"),
});

type FirmaOgesi = { ad: string; slug: string; rol: string; adres: string; durum: string };

export function GirisFormu({
  hedef,
  firmalariGetir,
  sifreSifirlamaYolu = "/sifremi-unuttum",
}: {
  /** Firma giriş sayfasında: girişten sonra gidilecek yol */
  hedef?: string;
  firmalariGetir?: () => Promise<{ girisli: boolean; firmalar: FirmaOgesi[]; admin: string | null }>;
  sifreSifirlamaYolu?: string;
}) {
  const [sifreGorunur, setSifreGorunur] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bekliyor, baslat] = useTransition();
  const [liste, setListe] = useState<{ firmalar: FirmaOgesi[]; admin: string | null } | null>(null);
  const f = useForm<z.infer<typeof sema>>({ resolver: zodResolver(sema), defaultValues: { eposta: "", sifre: "" } });

  const gonder = f.handleSubmit((v) =>
    baslat(async () => {
      setHata(null);
      const r = await authClient.signIn.email({ email: v.eposta, password: v.sifre });
      if (r.error) {
        setHata(
          r.error.status === 429
            ? "Çok fazla deneme yaptınız. Lütfen bir dakika sonra tekrar deneyin."
            : "E-posta veya şifre hatalı.",
        );
        return;
      }
      if (hedef) {
        window.location.href = hedef;
        return;
      }
      if (firmalariGetir) {
        const s = await firmalariGetir();
        if (s.firmalar.length === 1 && !s.admin) {
          window.location.href = s.firmalar[0]!.adres;
          return;
        }
        setListe({ firmalar: s.firmalar, admin: s.admin });
      }
    }),
  );

  if (liste) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Devam etmek istediğiniz firmayı seçin:</p>
        {liste.firmalar.map((fi) => (
          <a key={fi.slug} href={fi.adres} className="flex items-center gap-3 rounded-lg border p-3 hover:bg-accent">
            <Building2 className="h-5 w-5 text-primary" />
            <span className="flex-1">
              <span className="block font-medium">{fi.ad}</span>
              <span className="text-xs text-muted-foreground">{fi.rol}</span>
            </span>
            <ChevronRight className="h-4 w-4" />
          </a>
        ))}
        {liste.admin && (
          <a href={liste.admin} className="block rounded-lg border border-dashed p-3 text-sm hover:bg-accent">
            Süper admin paneli →
          </a>
        )}
        {liste.firmalar.length === 0 && !liste.admin && (
          <Uyari>
            Henüz bir firmaya üye değilsiniz. <Link href="/kayit" className="text-primary underline">Yeni firma oluşturun</Link> veya
            sizi davet eden firmadan davet bağlantısı isteyin.
          </Uyari>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={gonder} className="space-y-4" noValidate>
      {hata && <Uyari tur="hata">{hata}</Uyari>}
      <Alan etiket="E-posta" ad="eposta" hata={f.formState.errors.eposta?.message}>
        <Girdi id="eposta" type="email" placeholder="ornek@firma.com" autoComplete="email" {...f.register("eposta")} />
      </Alan>
      <Alan etiket="Şifre" ad="sifre" hata={f.formState.errors.sifre?.message}>
        <div className="relative">
          <Girdi id="sifre" type={sifreGorunur ? "text" : "password"} placeholder="Şifrenizi girin" autoComplete="current-password" className="pr-12" {...f.register("sifre")} />
          <button type="button" aria-label={sifreGorunur ? "Şifreyi gizle" : "Şifreyi göster"} aria-pressed={sifreGorunur} onClick={() => setSifreGorunur(v => !v)} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-lg text-muted-foreground hover:text-foreground">
            {sifreGorunur ? <EyeOff size={19}/> : <Eye size={19}/>}
          </button>
        </div>
      </Alan>
      <Dugme type="submit" className="w-full" disabled={bekliyor}>
        {bekliyor ? <Loader2 className="animate-spin" /> : null} {bekliyor ? "Giriş yapılıyor…" : "Giriş yap"} {!bekliyor && <ArrowRight size={18}/>}
      </Dugme>
      <p className="text-center text-sm">
        <Link href={sifreSifirlamaYolu} className="text-muted-foreground hover:text-foreground">
          Şifremi unuttum
        </Link>
      </p>
    </form>
  );
}
