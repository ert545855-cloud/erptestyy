"use client";

import { GonderDugmesi, IslemFormu, OnayliIslem } from "@/components/istemci";
import { Alan, Girdi, Rozet } from "@/components/ui";
import { Kopyala } from "@/components/kopyala";
import { cariMesajEylemi, odemeLinkiEylemi, odemeLinkiIptalEylemi } from "../eylemler";

type Link = { id: string; url: string; tutar: string; durum: string; suresiDoldu: boolean; tarih: string };

const DURUM: Record<string, [string, "uyari" | "basari" | "gri"]> = {
  bekliyor: ["Bekliyor", "uyari"],
  odendi: ["Ödendi", "basari"],
  iptal: ["İptal", "gri"],
};

export function OdemeLinkiFormu({ cariId, varsayilanTutar, mesajVar, telefonVar, epostaVar }: { cariId: string; varsayilanTutar: string; mesajVar: boolean; telefonVar: boolean; epostaVar: boolean }) {
  return (
    <IslemFormu eylem={odemeLinkiEylemi} className="space-y-3">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="cariId" value={cariId} />
          <div className="grid grid-cols-2 gap-3">
            <Alan etiket="Tutar (₺)" hata={hatalar.tutar?.[0]}>
              <Girdi name="tutar" inputMode="decimal" defaultValue={varsayilanTutar} required />
            </Alan>
            <Alan etiket="Açıklama" hata={hatalar.aciklama?.[0]}>
              <Girdi name="aciklama" placeholder="Kasım bakiyesi" maxLength={200} />
            </Alan>
          </div>
          <div className="space-y-1 text-sm">
            {mesajVar && (
              <label className="flex items-center gap-2">
                <input type="checkbox" name="mesaj" defaultChecked={telefonVar} disabled={!telefonVar} />
                SMS/WhatsApp ile gönder{!telefonVar && " (telefon kayıtlı değil)"}
              </label>
            )}
            <label className="flex items-center gap-2">
              <input type="checkbox" name="eposta" disabled={!epostaVar} />
              E-postayla gönder{!epostaVar && " (e-posta kayıtlı değil)"}
            </label>
          </div>
          <GonderDugmesi boyut="kucuk" bekleme="Hazırlanıyor…">
            Ödeme bağlantısı oluştur
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function OdemeLinkleri({ linkler }: { linkler: Link[] }) {
  if (linkler.length === 0) return null;
  return (
    <ul className="space-y-3">
      {linkler.map((l) => {
        const [ad, tur] = l.suresiDoldu ? (["Süresi doldu", "gri"] as const) : (DURUM[l.durum] ?? [l.durum, "gri"]);
        return (
          <li key={l.id} className="space-y-1.5 rounded-lg border p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium tabular-nums">{l.tutar}</span>
              <span className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{l.tarih}</span>
                <Rozet tur={tur}>{ad}</Rozet>
              </span>
            </div>
            {l.durum === "bekliyor" && !l.suresiDoldu && (
              <>
                <Kopyala metin={l.url} etiket="" />
                <OnayliIslem eylem={odemeLinkiIptalEylemi} tur="hayalet" onayMetni="Bağlantı iptal edilsin mi? Müşteri bu bağlantıyla ödeyemez." gizliAlanlar={{ id: l.id }}>
                  İptal et
                </OnayliIslem>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function MesajFormu({ cariId }: { cariId: string }) {
  return (
    <IslemFormu eylem={cariMesajEylemi} sifirla className="space-y-3">
      {({ hatalar }) => (
        <>
          <input type="hidden" name="cariId" value={cariId} />
          <Alan etiket="Mesaj" hata={hatalar.metin?.[0]}>
            <textarea name="metin" rows={3} maxLength={900} required className="w-full rounded-md border bg-background px-3 py-2 text-sm" placeholder="Siparişiniz hazır, yarın teslim edilecektir." />
          </Alan>
          <GonderDugmesi boyut="kucuk" bekleme="Gönderiliyor…">
            Gönder
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}
