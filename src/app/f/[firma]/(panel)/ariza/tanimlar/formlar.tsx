"use client";

import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Girdi, MetinAlani, Secim } from "@/components/ui";
import { ekipmanEylemi, kategoriEylemi, konumEylemi, slaEylemi } from "../eylemler";

type Sec = { id: string; ad: string };

export function KategoriFormu({ v }: { v?: { id: string; ad: string; aktif: boolean } }) {
  return (
    <IslemFormu eylem={kategoriEylemi} sifirla={!v} className="flex flex-wrap items-end gap-2">
      {({ hatalar }) => (
        <>
          {v && <input type="hidden" name="id" value={v.id} />}
          <Alan etiket={v ? "" : "Yeni kategori"} ad={`kat-${v?.id ?? "yeni"}`} hata={hatalar.ad} className="flex-1">
            <Girdi id={`kat-${v?.id ?? "yeni"}`} name="ad" defaultValue={v?.ad ?? ""} placeholder="Ör. Jeneratör" />
          </Alan>
          <label className="flex items-center gap-1.5 pb-2 text-sm">
            <input type="checkbox" name="aktif" defaultChecked={v?.aktif ?? true} /> Kullanımda
          </label>
          <GonderDugmesi tur={v ? "hayalet" : "ikincil"} boyut="kucuk" bekleme="…">{v ? "Kaydet" : "Ekle"}</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function KonumFormu({ taban, cariler, v }: { taban: string; cariler: { id: string; unvan: string }[] | null; v?: { id: string; ad: string; kat: string | null; tur: string; cariId: string | null } }) {
  return (
    <IslemFormu eylem={konumEylemi} sifirla={!v} basariYonlendir={v ? `${taban}/ariza/tanimlar#konumlar` : undefined} className="grid gap-3 sm:grid-cols-5 sm:items-end">
      {({ hatalar }) => (
        <>
          {v && <input type="hidden" name="id" value={v.id} />}
          <Alan etiket="Konum adı" ad="konum-ad" hata={hatalar.ad} className="sm:col-span-2">
            <Girdi id="konum-ad" name="ad" defaultValue={v?.ad ?? ""} placeholder="Ör. Z-14 LC Waikiki / Otopark B1 / Kazan dairesi" />
          </Alan>
          <Alan etiket="Kat" ad="konum-kat">
            <Girdi id="konum-kat" name="kat" defaultValue={v?.kat ?? ""} placeholder="Zemin, 1, -1…" />
          </Alan>
          <Alan etiket="Tür" ad="konum-tur">
            <Secim id="konum-tur" name="tur" defaultValue={v?.tur ?? "magaza"}>
              <option value="magaza">Mağaza</option>
              <option value="ortak_alan">Ortak alan</option>
              <option value="teknik">Teknik alan</option>
              <option value="diger">Diğer</option>
            </Secim>
          </Alan>
          {cariler ? (
            <Alan etiket="Kiracı (cari)" ad="konum-cari">
              <Secim id="konum-cari" name="cariId" defaultValue={v?.cariId ?? ""}>
                <option value="">—</option>
                {cariler.map((c) => <option key={c.id} value={c.id}>{c.unvan}</option>)}
              </Secim>
            </Alan>
          ) : <span />}
          <div className="sm:col-span-5">
            <GonderDugmesi tur="ikincil" boyut="kucuk">{v ? "Konumu kaydet" : "Konum ekle"}</GonderDugmesi>
          </div>
        </>
      )}
    </IslemFormu>
  );
}

export function EkipmanFormu({
  taban,
  konumlar,
  kategoriler,
  v,
}: {
  taban: string;
  konumlar: (Sec & { kat: string | null })[];
  kategoriler: Sec[];
  v?: { id: string; ad: string; kod: string | null; konumId: string | null; kategoriId: string | null; marka: string | null; model: string | null; seriNo: string | null; notlar: string | null };
}) {
  return (
    <IslemFormu eylem={ekipmanEylemi} sifirla={!v} basariYonlendir={v ? `${taban}/ariza/tanimlar#ekipmanlar` : undefined} className="grid gap-3 sm:grid-cols-4 sm:items-end">
      {({ hatalar }) => (
        <>
          {v && <input type="hidden" name="id" value={v.id} />}
          <Alan etiket="Ekipman" ad="ek-ad" hata={hatalar.ad} className="sm:col-span-2">
            <Girdi id="ek-ad" name="ad" defaultValue={v?.ad ?? ""} placeholder="Ör. Asansör A3 / Chiller 2" />
          </Alan>
          <Alan etiket="Kod / demirbaş no" ad="ek-kod">
            <Girdi id="ek-kod" name="kod" defaultValue={v?.kod ?? ""} />
          </Alan>
          <Alan etiket="Kategori" ad="ek-kat">
            <Secim id="ek-kat" name="kategoriId" defaultValue={v?.kategoriId ?? ""}>
              <option value="">—</option>
              {kategoriler.map((c) => <option key={c.id} value={c.id}>{c.ad}</option>)}
            </Secim>
          </Alan>
          <Alan etiket="Konum" ad="ek-konum">
            <Secim id="ek-konum" name="konumId" defaultValue={v?.konumId ?? ""}>
              <option value="">—</option>
              {konumlar.map((c) => <option key={c.id} value={c.id}>{c.kat ? `${c.kat} · ` : ""}{c.ad}</option>)}
            </Secim>
          </Alan>
          <Alan etiket="Marka" ad="ek-marka"><Girdi id="ek-marka" name="marka" defaultValue={v?.marka ?? ""} /></Alan>
          <Alan etiket="Model" ad="ek-model"><Girdi id="ek-model" name="model" defaultValue={v?.model ?? ""} /></Alan>
          <Alan etiket="Seri no" ad="ek-seri"><Girdi id="ek-seri" name="seriNo" defaultValue={v?.seriNo ?? ""} /></Alan>
          <Alan etiket="Not (servis firması, garanti…)" ad="ek-not" className="sm:col-span-4">
            <MetinAlani id="ek-not" name="notlar" rows={2} defaultValue={v?.notlar ?? ""} />
          </Alan>
          <div className="sm:col-span-4">
            <GonderDugmesi tur="ikincil" boyut="kucuk">{v ? "Ekipmanı kaydet" : "Ekipman ekle"}</GonderDugmesi>
          </div>
        </>
      )}
    </IslemFormu>
  );
}

const SLA = [
  { kod: "acil", ad: "Acil" },
  { kod: "yuksek", ad: "Yüksek" },
  { kod: "normal", ad: "Normal" },
  { kod: "dusuk", ad: "Düşük" },
] as const;

export function SlaFormu({ v }: { v: Record<string, number> }) {
  return (
    <IslemFormu eylem={slaEylemi} className="grid gap-3 sm:grid-cols-5 sm:items-end">
      {({ hatalar }) => (
        <>
          {SLA.map((s) => (
            <Alan key={s.kod} etiket={`${s.ad} (saat)`} ad={`sla-${s.kod}`} hata={hatalar[s.kod]}>
              <Girdi id={`sla-${s.kod}`} name={s.kod} inputMode="numeric" defaultValue={v[s.kod]} />
            </Alan>
          ))}
          <GonderDugmesi tur="ikincil" boyut="kucuk">Kaydet</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
