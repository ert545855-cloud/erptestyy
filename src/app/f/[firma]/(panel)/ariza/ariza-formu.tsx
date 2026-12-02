"use client";

import { useState } from "react";
import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Girdi, MetinAlani, Secim } from "@/components/ui";
import { arizaKaydetEylemi } from "./eylemler";

type Secenekler = {
  kategoriler: { id: string; ad: string; aktif: boolean }[];
  konumlar: { id: string; ad: string; kat: string | null; cariId: string | null }[];
  ekipmanlar: { id: string; ad: string; kod: string | null; konumId: string | null }[];
  kisiler: { id: string; ad: string }[];
  cariler: { id: string; unvan: string }[] | null;
};

export type ArizaVarsayilan = {
  id?: string;
  baslik?: string;
  aciklama?: string | null;
  kategoriId?: string | null;
  konumId?: string | null;
  ekipmanId?: string | null;
  cariId?: string | null;
  bildiren?: string | null;
  oncelik?: string;
  atananKullaniciId?: string | null;
};

const ONCELIK = [
  { kod: "acil", ad: "Acil", aciklama: "Güvenlik riski / işletme durdu" },
  { kod: "yuksek", ad: "Yüksek", aciklama: "Mağaza etkileniyor" },
  { kod: "normal", ad: "Normal", aciklama: "Planlı çözülebilir" },
  { kod: "dusuk", ad: "Düşük", aciklama: "Acelesi yok" },
];

export function ArizaFormu({ taban, s, v = {}, slaSaat }: { taban: string; s: Secenekler; v?: ArizaVarsayilan; slaSaat: Record<string, number> }) {
  const [konumId, setKonumId] = useState(v.konumId ?? "");
  const [cariId, setCariId] = useState(v.cariId ?? "");
  const [oncelik, setOncelik] = useState(v.oncelik ?? "normal");
  const ekipmanlar = s.ekipmanlar.filter((e) => !konumId || !e.konumId || e.konumId === konumId);

  return (
    <IslemFormu eylem={arizaKaydetEylemi} className="space-y-5">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="taban" value={taban} />
          {v.id && <input type="hidden" name="id" value={v.id} />}
          <Alan etiket="Ne arızalandı?" ad="baslik" hata={hatalar.baslik}>
            <Girdi id="baslik" name="baslik" defaultValue={v.baslik ?? ""} placeholder="Ör. B2 girişindeki yürüyen merdiven durdu" autoFocus={!v.id} />
          </Alan>
          <div className="grid gap-4 sm:grid-cols-2">
            <Alan etiket="Kategori" ad="kategoriId" hata={hatalar.kategoriId}>
              <Secim id="kategoriId" name="kategoriId" defaultValue={v.kategoriId ?? ""}>
                <option value="">Seçin</option>
                {s.kategoriler.filter((c) => c.aktif || c.id === v.kategoriId).map((c) => <option key={c.id} value={c.id}>{c.ad}</option>)}
              </Secim>
            </Alan>
            <Alan etiket="Konum" ad="konumId" hata={hatalar.konumId} aciklama={s.konumlar.length ? undefined : "Konumları Arıza → Tanımlar'dan ekleyin"}>
              <Secim
                id="konumId"
                name="konumId"
                value={konumId}
                onChange={(e) => {
                  setKonumId(e.target.value);
                  const kn = s.konumlar.find((x) => x.id === e.target.value);
                  if (kn?.cariId && !cariId) setCariId(kn.cariId);
                }}
              >
                <option value="">Seçin</option>
                {s.konumlar.map((c) => <option key={c.id} value={c.id}>{c.kat ? `${c.kat} · ` : ""}{c.ad}</option>)}
              </Secim>
            </Alan>
            <Alan etiket="Ekipman (isteğe bağlı)" ad="ekipmanId">
              <Secim id="ekipmanId" name="ekipmanId" defaultValue={v.ekipmanId ?? ""}>
                <option value="">—</option>
                {ekipmanlar.map((c) => <option key={c.id} value={c.id}>{c.ad}{c.kod ? ` (${c.kod})` : ""}</option>)}
              </Secim>
            </Alan>
            <Alan etiket="Bildiren" ad="bildiren" aciklama="Arızayı haber veren kişi ya da mağaza">
              <Girdi id="bildiren" name="bildiren" defaultValue={v.bildiren ?? ""} placeholder="Ör. Mağaza müdürü Ayşe H." />
            </Alan>
          </div>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Öncelik</legend>
            <div className="grid gap-2 sm:grid-cols-4">
              {ONCELIK.map((o) => (
                <label key={o.kod} className={`cursor-pointer rounded-lg border p-3 text-sm ${oncelik === o.kod ? "border-primary bg-primary/5" : ""}`}>
                  <input type="radio" name="oncelik" value={o.kod} checked={oncelik === o.kod} onChange={() => setOncelik(o.kod)} className="sr-only" />
                  <span className="font-medium">{o.ad}</span>
                  <span className="block text-xs text-muted-foreground">{o.aciklama}</span>
                  <span className="block text-xs text-muted-foreground">Hedef: {slaSaat[o.kod]} saat</span>
                </label>
              ))}
            </div>
          </fieldset>

          <Alan etiket="Açıklama" ad="aciklama" hata={hatalar.aciklama}>
            <MetinAlani id="aciklama" name="aciklama" rows={4} defaultValue={v.aciklama ?? ""} placeholder="Ne oldu, ne zamandan beri, nerede?" />
          </Alan>

          <div className="grid gap-4 sm:grid-cols-2">
            <Alan etiket="Atanan teknisyen" ad="atananKullaniciId" hata={hatalar.atananKullaniciId}>
              <Secim id="atananKullaniciId" name="atananKullaniciId" defaultValue={v.atananKullaniciId ?? ""}>
                <option value="">Henüz atama yok</option>
                {s.kisiler.map((c) => <option key={c.id} value={c.id}>{c.ad}</option>)}
              </Secim>
            </Alan>
            {s.cariler && (
              <Alan etiket="Masraf kime yansıtılacak? (kiracı)" ad="cariId" aciklama="Boşsa konumun kiracısı kullanılır">
                <Secim id="cariId" name="cariId" value={cariId} onChange={(e) => setCariId(e.target.value)}>
                  <option value="">Yansıtılmayacak</option>
                  {s.cariler.map((c) => <option key={c.id} value={c.id}>{c.unvan}</option>)}
                </Secim>
              </Alan>
            )}
          </div>
          <GonderDugmesi>{v.id ? "Kaydet" : "Kaydı aç"}</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
