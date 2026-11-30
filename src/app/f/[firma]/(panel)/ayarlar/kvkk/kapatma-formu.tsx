"use client";

import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi, MetinAlani } from "@/components/ui";
import { hesapKapatmaEylemi } from "../eylemler";

export function KapatmaFormu() {
  return (
    <IslemFormu eylem={hesapKapatmaEylemi} className="space-y-3">
      {() => (
        <>
          <Alan etiket="Sebep (isteğe bağlı)"><MetinAlani name="aciklama" rows={2} /></Alan>
          <Alan etiket='Onaylamak için "KAPAT" yazın'><Girdi name="onay" autoComplete="off" /></Alan>
          <GonderDugmesi tur="tehlike">Kapatma talebi oluştur</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
