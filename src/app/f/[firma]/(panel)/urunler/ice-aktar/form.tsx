"use client";

import { useActionState } from "react";
import Link from "next/link";
import { GonderDugmesi } from "@/components/istemci";
import { Uyari } from "@/components/ui";
import { iceAktarEylemi } from "../eylemler";

export function IceAktarFormu({ taban }: { taban: string }) {
  const [durum, gonder] = useActionState(iceAktarEylemi, null);
  return (
    <form action={gonder} className="space-y-4">
      <input type="file" name="dosya" accept=".xlsx" required className="block w-full text-sm" />
      <GonderDugmesi bekleme="Aktarılıyor…">Aktar</GonderDugmesi>
      {durum && !durum.ok && <Uyari tur="hata">{durum.mesaj}</Uyari>}
      {durum?.ok && durum.veri && (
        <Uyari tur={durum.veri.hatalar.length ? "uyari" : "basari"}>
          <p>
            {durum.veri.eklenen} ürün eklendi, {durum.veri.guncellenen} ürün güncellendi.
            {durum.veri.hatalar.length > 0 && ` ${durum.veri.hatalar.length} satır atlandı:`}
          </p>
          {durum.veri.hatalar.length > 0 && (
            <ul className="mt-2 max-h-60 list-disc overflow-auto pl-5">
              {durum.veri.hatalar.map((h) => (
                <li key={h.satir}>
                  Satır {h.satir}: {h.mesaj}
                </li>
              ))}
            </ul>
          )}
          <Link href={`${taban}/urunler`} className="mt-2 inline-block text-primary underline">
            Ürünlere dön
          </Link>
        </Uyari>
      )}
    </form>
  );
}
