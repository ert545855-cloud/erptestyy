"use client";

import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Girdi, MetinAlani, Secim } from "@/components/ui";
import { bakimPlanEylemi } from "../eylemler";

type Sec = { kategoriler: { id: string; ad: string; aktif: boolean }[]; konumlar: { id: string; ad: string; kat: string | null }[]; ekipmanlar: { id: string; ad: string; kod: string | null }[]; kisiler: { id: string; ad: string }[] };

export type BakimVarsayilan = {
  id?: string;
  ad?: string;
  aciklama?: string | null;
  ekipmanId?: string | null;
  konumId?: string | null;
  kategoriId?: string | null;
  periyotBirim?: string;
  periyotAralik?: number;
  sonrakiTarih?: string;
  onceGun?: number;
  atananKullaniciId?: string | null;
  oncelik?: string;
  kontrolListesi?: string;
  aktif?: boolean;
};

export function BakimFormu({ taban, s, v = {} }: { taban: string; s: Sec; v?: BakimVarsayilan }) {
  return (
    <IslemFormu eylem={bakimPlanEylemi} className="space-y-4">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="taban" value={taban} />
          {v.id && <input type="hidden" name="id" value={v.id} />}
          <Alan etiket="Plan adı" ad="ad" hata={hatalar.ad}>
            <Girdi id="ad" name="ad" defaultValue={v.ad ?? ""} placeholder="Ör. Asansör A3 aylık periyodik bakım" />
          </Alan>
          <div className="grid gap-4 sm:grid-cols-3">
            <Alan etiket="Ekipman" ad="ekipmanId">
              <Secim id="ekipmanId" name="ekipmanId" defaultValue={v.ekipmanId ?? ""}>
                <option value="">—</option>
                {s.ekipmanlar.map((c) => <option key={c.id} value={c.id}>{c.ad}{c.kod ? ` (${c.kod})` : ""}</option>)}
              </Secim>
            </Alan>
            <Alan etiket="Konum" ad="konumId">
              <Secim id="konumId" name="konumId" defaultValue={v.konumId ?? ""}>
                <option value="">—</option>
                {s.konumlar.map((c) => <option key={c.id} value={c.id}>{c.kat ? `${c.kat} · ` : ""}{c.ad}</option>)}
              </Secim>
            </Alan>
            <Alan etiket="Kategori" ad="kategoriId">
              <Secim id="kategoriId" name="kategoriId" defaultValue={v.kategoriId ?? ""}>
                <option value="">—</option>
                {s.kategoriler.filter((c) => c.aktif || c.id === v.kategoriId).map((c) => <option key={c.id} value={c.id}>{c.ad}</option>)}
              </Secim>
            </Alan>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <Alan etiket="Her" ad="periyotAralik" hata={hatalar.periyotAralik}>
              <Girdi id="periyotAralik" name="periyotAralik" inputMode="numeric" defaultValue={v.periyotAralik ?? 1} />
            </Alan>
            <Alan etiket="Periyot" ad="periyotBirim">
              <Secim id="periyotBirim" name="periyotBirim" defaultValue={v.periyotBirim ?? "ay"}>
                <option value="gun">gün</option>
                <option value="hafta">hafta</option>
                <option value="ay">ay</option>
                <option value="yil">yıl</option>
              </Secim>
            </Alan>
            <Alan etiket="Sıradaki bakım günü" ad="sonrakiTarih" hata={hatalar.sonrakiTarih}>
              <Girdi id="sonrakiTarih" name="sonrakiTarih" type="date" defaultValue={v.sonrakiTarih ?? ""} />
            </Alan>
            <Alan etiket="Kaç gün önce açılsın" ad="onceGun" aciklama="0 = bakım günü">
              <Girdi id="onceGun" name="onceGun" inputMode="numeric" defaultValue={v.onceGun ?? 0} />
            </Alan>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Alan etiket="Sorumlu" ad="atananKullaniciId">
              <Secim id="atananKullaniciId" name="atananKullaniciId" defaultValue={v.atananKullaniciId ?? ""}>
                <option value="">Atama yok</option>
                {s.kisiler.map((c) => <option key={c.id} value={c.id}>{c.ad}</option>)}
              </Secim>
            </Alan>
            <Alan etiket="Öncelik" ad="oncelik">
              <Secim id="oncelik" name="oncelik" defaultValue={v.oncelik ?? "normal"}>
                <option value="acil">Acil</option>
                <option value="yuksek">Yüksek</option>
                <option value="normal">Normal</option>
                <option value="dusuk">Düşük</option>
              </Secim>
            </Alan>
          </div>
          <Alan etiket="Kontrol listesi (her satıra bir madde)" ad="kontrolListesi" aciklama="İş emrinde işaretlenecek maddeler">
            <MetinAlani id="kontrolListesi" name="kontrolListesi" rows={5} defaultValue={v.kontrolListesi ?? ""} placeholder={"Halat ve makaralar kontrol edildi\nAcil durum freni test edildi\nKabin aydınlatması ve alarm kontrol edildi"} />
          </Alan>
          <Alan etiket="Açıklama" ad="aciklama">
            <MetinAlani id="aciklama" name="aciklama" rows={2} defaultValue={v.aciklama ?? ""} placeholder="Servis firması, sözleşme no…" />
          </Alan>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="aktif" defaultChecked={v.aktif ?? true} /> Plan etkin (vadesi gelince iş emri açılır)
          </label>
          <GonderDugmesi>{v.id ? "Kaydet" : "Planı oluştur"}</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
