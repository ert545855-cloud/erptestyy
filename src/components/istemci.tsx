"use client";

import * as React from "react";
import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Moon, Sun, Monitor, Loader2 } from "lucide-react";
import { Dugme, Uyari, type DugmeProps } from "./ui";

export type IslemSonucu<T = unknown> = {
  ok: boolean;
  mesaj?: string;
  hatalar?: Record<string, string[]>;
  veri?: T;
};

export function GonderDugmesi({ children, bekleme = "Kaydediliyor…", ...p }: DugmeProps & { bekleme?: string }) {
  const { pending } = useFormStatus();
  return (
    <Dugme type="submit" disabled={pending || p.disabled} {...p}>
      {pending && <Loader2 className="animate-spin" />}
      {pending ? bekleme : children}
    </Dugme>
  );
}

type Eylem = (onceki: IslemSonucu | null, fd: FormData) => Promise<IslemSonucu>;

/**
 * Server action formu: hata/başarı mesajını gösterir, alan hatalarını render prop ile verir.
 * basariYonlendir: başarılıysa gidilecek adres (veri.yonlendir ile de dönebilir)
 */
export function IslemFormu({
  eylem,
  children,
  className,
  basariYonlendir,
  sifirla = false,
  onBasari,
}: {
  eylem: Eylem;
  children: (durum: { hatalar: Record<string, string[]>; bekliyor: boolean }) => React.ReactNode;
  className?: string;
  basariYonlendir?: string;
  sifirla?: boolean;
  onBasari?: (s: IslemSonucu) => void;
}) {
  const [durum, gonder, bekliyor] = useActionState(eylem, null);
  const router = useRouter();
  const formRef = React.useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!durum?.ok) return;
    onBasari?.(durum);
    const hedef = (durum.veri as { yonlendir?: string } | undefined)?.yonlendir ?? basariYonlendir;
    if (hedef?.startsWith("http")) window.location.href = hedef;
    else if (hedef) router.push(hedef);
    else router.refresh();
    if (sifirla) formRef.current?.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [durum]);

  return (
    <form ref={formRef} action={gonder} className={className} noValidate>
      {durum?.mesaj && (
        <Uyari tur={durum.ok ? "basari" : "hata"} className="mb-4">
          {durum.mesaj}
        </Uyari>
      )}
      {children({ hatalar: durum?.hatalar ?? {}, bekliyor })}
    </form>
  );
}

/** Tek düğmelik onaylı işlem (sil, onayla, iptal vb.) */
export function OnayliIslem({
  eylem,
  onayMetni,
  children,
  tur = "cerceve",
  boyut = "kucuk",
  gizliAlanlar = {},
}: {
  eylem: Eylem;
  onayMetni?: string;
  children: React.ReactNode;
  tur?: DugmeProps["tur"];
  boyut?: DugmeProps["boyut"];
  gizliAlanlar?: Record<string, string>;
}) {
  const [durum, gonder] = useActionState(eylem, null);
  const router = useRouter();
  useEffect(() => {
    if (!durum) return;
    if (durum.ok) {
      const hedef = (durum.veri as { yonlendir?: string } | undefined)?.yonlendir;
      if (hedef) router.push(hedef);
      else router.refresh();
    } else if (durum.mesaj) {
      window.alert(durum.mesaj);
    }
  }, [durum, router]);
  return (
    <form
      action={gonder}
      onSubmit={(e) => {
        if (onayMetni && !window.confirm(onayMetni)) e.preventDefault();
      }}
      className="inline"
    >
      {Object.entries(gizliAlanlar).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <GonderDugmesi tur={tur} boyut={boyut} bekleme="…">
        {children}
      </GonderDugmesi>
    </form>
  );
}

export function TemaDugmesi() {
  const { theme, setTheme } = useTheme();
  const [hazir, setHazir] = React.useState(false);
  useEffect(() => setHazir(true), []);
  const sonraki = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
  const Ikon = !hazir ? Monitor : theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const ad = theme === "light" ? "Açık" : theme === "dark" ? "Koyu" : "Sistem";
  return (
    <Dugme tur="hayalet" boyut="ikon" type="button" onClick={() => setTheme(sonraki)} title={`Tema: ${ad}`} aria-label={`Tema: ${ad}`}>
      <Ikon />
    </Dugme>
  );
}
