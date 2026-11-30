"use client";

import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { driveKaldirEylemi, simdiYedekleEylemi } from "./eylemler";

export function DriveIslemleri() {
  return (
    <div className="flex flex-wrap gap-2">
      <IslemFormu eylem={simdiYedekleEylemi}>
        {() => (
          <GonderDugmesi boyut="kucuk" bekleme="Yedekleniyor…">
            Şimdi yedekle
          </GonderDugmesi>
        )}
      </IslemFormu>
      <IslemFormu eylem={driveKaldirEylemi}>
        {() => (
          <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Kaldırılıyor…">
            Bağlantıyı kaldır
          </GonderDugmesi>
        )}
      </IslemFormu>
    </div>
  );
}
