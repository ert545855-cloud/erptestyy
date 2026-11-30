"use client";

import Link from "next/link";
import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi } from "@/components/ui";
import { davetKabulEylemi } from "./eylemler";

export function DavetKabulFormu({ token, mod, eposta }: { token: string; mod: "oturum" | "yeni"; eposta: string }) {
  return (
    <IslemFormu eylem={davetKabulEylemi} className="space-y-4">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="token" value={token} />
          {mod === "oturum" ? (
            <p className="text-sm">{eposta} olarak giriş yaptınız.</p>
          ) : (
            <>
              <Alan etiket="Ad soyad" ad="adSoyad" hata={hatalar.adSoyad}>
                <Girdi id="adSoyad" name="adSoyad" autoComplete="name" />
              </Alan>
              <Alan etiket="Şifre" ad="sifre" hata={hatalar.sifre} aciklama="En az 8 karakter, en az bir rakam">
                <Girdi id="sifre" name="sifre" type="password" autoComplete="new-password" />
              </Alan>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="kvkk" required className="mt-1" />
                <span><Link href="/kvkk" target="_blank" className="text-primary underline">KVKK Aydınlatma Metni</Link>&apos;ni okudum.</span>
              </label>
            </>
          )}
          <GonderDugmesi className="w-full">Daveti kabul et</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
