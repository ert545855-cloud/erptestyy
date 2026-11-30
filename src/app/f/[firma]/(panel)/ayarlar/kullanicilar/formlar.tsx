"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { IslemFormu, GonderDugmesi, OnayliIslem } from "@/components/istemci";
import { Alan, Girdi, Rozet, Secim, TH, TSatir } from "@/components/ui";
import { davetEylemi, uyeGuncelleEylemi } from "../eylemler";

export function DavetFormu({ roller }: { roller: { id: string; ad: string }[] }) {
  return (
    <IslemFormu eylem={davetEylemi} sifirla className="space-y-3">
      {({ hatalar }) => (
        <>
          <Alan etiket="E-posta" ad="eposta" hata={hatalar.eposta}>
            <Girdi id="eposta" name="eposta" type="email" />
          </Alan>
          <Alan etiket="Rol" ad="rolId" hata={hatalar.rolId}>
            <Secim id="rolId" name="rolId">
              {roller.map((r) => <option key={r.id} value={r.id}>{r.ad}</option>)}
            </Secim>
          </Alan>
          <GonderDugmesi className="w-full">Davet gönder</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function UyeSatiri({
  uye,
  roller,
  duzenler,
}: {
  uye: { uyelikId: string; ad: string; eposta: string; rolId: string; rol: string; aktif: boolean; eklenme: string };
  roller: { id: string; ad: string }[];
  duzenler: boolean;
}) {
  const [durum, gonder] = useActionState(uyeGuncelleEylemi, null);
  const router = useRouter();
  useEffect(() => {
    if (durum?.ok) router.refresh();
    else if (durum?.mesaj) alert(durum.mesaj);
  }, [durum, router]);
  return (
    <TSatir>
      <TH>
        <span className="font-medium">{uye.ad}</span>
        <span className="block text-xs text-muted-foreground">{uye.eposta}</span>
      </TH>
      <TH>
        {duzenler ? (
          <form action={gonder}>
            <input type="hidden" name="id" value={uye.uyelikId} />
            <Secim name="rolId" defaultValue={uye.rolId} className="h-8 text-xs" onChange={(e) => e.currentTarget.form?.requestSubmit()}>
              {roller.map((r) => <option key={r.id} value={r.id}>{r.ad}</option>)}
            </Secim>
          </form>
        ) : (
          uye.rol
        )}
      </TH>
      <TH>{uye.aktif ? <Rozet tur="basari">Aktif</Rozet> : <Rozet tur="gri">Pasif</Rozet>}</TH>
      <TH className="text-right">
        {duzenler && (
          <OnayliIslem
            eylem={uyeGuncelleEylemi}
            gizliAlanlar={{ id: uye.uyelikId, aktif: uye.aktif ? "false" : "true" }}
            onayMetni={uye.aktif ? `${uye.ad} pasifleştirilsin mi? Firmaya erişemeyecek.` : undefined}
          >
            {uye.aktif ? "Pasifleştir" : "Aktifleştir"}
          </OnayliIslem>
        )}
      </TH>
    </TSatir>
  );
}
