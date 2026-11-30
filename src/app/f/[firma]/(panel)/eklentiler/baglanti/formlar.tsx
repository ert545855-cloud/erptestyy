"use client";

import { useRef } from "react";
import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Girdi, Secim } from "@/components/ui";
import { baglantiIslemEylemi, baglantiKaydetEylemi, parasutGecmisEylemi, parasutYenidenEylemi, testMesajiEylemi } from "./eylemler";

export type BaglantiAlaniUi = {
  ad: string;
  etiket: string;
  tip: "metin" | "gizli" | "secim";
  secenekler?: { deger: string; etiket: string }[];
  ipucu?: string;
  acik?: boolean;
  istegeBagli?: boolean;
};

/** Servis kimlik bilgileri. Gizli alanlar boş bırakılırsa kayıtlı değer korunur. */
export function BaglantiFormu({ tur, alanlar, yardim, kayitli, degerler }: { tur: string; alanlar: BaglantiAlaniUi[]; yardim: string[]; kayitli: boolean; degerler: Record<string, string> }) {
  return (
    <IslemFormu eylem={baglantiKaydetEylemi} className="space-y-4">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="tur" value={tur} />
          <div className="grid gap-3 sm:grid-cols-2">
            {alanlar.map((a) => {
              const eskiVar = kayitli && !a.acik;
              return (
                <Alan key={a.ad} etiket={a.etiket} hata={hatalar[a.ad]?.[0]}>
                  {a.tip === "secim" ? (
                    <Secim name={a.ad} defaultValue={degerler[a.ad] || a.secenekler?.[0]?.deger}>
                      {a.secenekler?.map((s) => (
                        <option key={s.deger} value={s.deger}>
                          {s.etiket}
                        </option>
                      ))}
                    </Secim>
                  ) : (
                    <Girdi
                      name={a.ad}
                      type={a.tip === "gizli" ? "password" : "text"}
                      autoComplete="off"
                      spellCheck={false}
                      defaultValue={a.acik ? (degerler[a.ad] ?? "") : ""}
                      placeholder={eskiVar ? "Kayıtlı · değiştirmek için girin" : a.ipucu}
                      required={!a.istegeBagli && !eskiVar}
                    />
                  )}
                </Alan>
              );
            })}
          </div>
          <details className="rounded-xl border p-3 text-sm" open={!kayitli}>
            <summary className="cursor-pointer font-medium">Bilgiler nereden alınır?</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
              {yardim.map((y) => (
                <li key={y}>{y}</li>
              ))}
              <li>Anahtarlar şifrelenerek saklanır; kaydetmeden önce bağlantı denenir.</li>
            </ol>
          </details>
          <GonderDugmesi bekleme="Bağlantı deneniyor…">{kayitli ? "Kaydet" : "Bağlan"}</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function BaglantiIslemleri({ tur, aktif }: { tur: string; aktif: boolean }) {
  const islem = useRef<HTMLInputElement>(null);
  const sec = (d: string) => () => islem.current && (islem.current.value = d);
  return (
    <IslemFormu eylem={baglantiIslemEylemi} className="flex flex-wrap gap-2">
      {() => (
        <>
          <input type="hidden" name="tur" value={tur} />
          <input ref={islem} type="hidden" name="islem" defaultValue="test" />
          <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Deneniyor…" onClick={sec("test")}>
            Bağlantıyı dene
          </GonderDugmesi>
          <GonderDugmesi boyut="kucuk" tur="hayalet" bekleme="…" onClick={sec(aktif ? "kapat" : "ac")}>
            {aktif ? "Durdur" : "Yeniden başlat"}
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function TestMesajiFormu({ tur }: { tur: string }) {
  return (
    <IslemFormu eylem={testMesajiEylemi} className="space-y-3">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="tur" value={tur} />
          <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
            <Alan etiket="Cep telefonu" hata={hatalar.telefon?.[0]}>
              <Girdi name="telefon" inputMode="tel" placeholder="05XX XXX XX XX" required />
            </Alan>
            <Alan etiket="Mesaj" hata={hatalar.metin?.[0]}>
              <Girdi name="metin" defaultValue="Bu bir deneme mesajıdır." maxLength={900} required />
            </Alan>
          </div>
          <GonderDugmesi boyut="kucuk" bekleme="Gönderiliyor…">
            Gönder
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

/** Geçmiş faturaları Paraşüt'e aktarma */
export function ParasutGecmisFormu({ varsayilanBaslangic, bugun }: { varsayilanBaslangic: string; bugun: string }) {
  return (
    <IslemFormu eylem={parasutGecmisEylemi} className="space-y-3">
      {({ hatalar }) => (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Alan etiket="Başlangıç" hata={hatalar.baslangic?.[0]}>
              <Girdi type="date" name="baslangic" defaultValue={varsayilanBaslangic} max={bugun} required />
            </Alan>
            <Alan etiket="Bitiş" hata={hatalar.bitis?.[0]}>
              <Girdi type="date" name="bitis" defaultValue={bugun} max={bugun} required />
            </Alan>
          </div>
          <GonderDugmesi boyut="kucuk" bekleme="Aktarılıyor…">
            Faturaları aktar
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function ParasutYenidenDugmesi({ id, etiket = "Hatalıları yeniden dene" }: { id?: string; etiket?: string }) {
  return (
    <IslemFormu eylem={parasutYenidenEylemi} className="inline">
      {() => (
        <>
          {id && <input type="hidden" name="id" value={id} />}
          <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Deneniyor…">
            {etiket}
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
