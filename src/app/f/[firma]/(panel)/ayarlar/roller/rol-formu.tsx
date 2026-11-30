"use client";

import { IslemFormu, GonderDugmesi } from "@/components/istemci";
import { Alan, Girdi } from "@/components/ui";
import { rolEylemi } from "../eylemler";

export function RolFormu({
  rol,
  moduller,
  eylemler,
  saltOkunur,
}: {
  rol: { id?: string; ad: string; aciklama: string; izinler: string[] };
  moduller: Record<string, string>;
  eylemler: Record<string, string>;
  saltOkunur?: boolean;
}) {
  return (
    <IslemFormu eylem={rolEylemi} sifirla={!rol.id} className="space-y-4">
      {({ hatalar }) => (
        <fieldset disabled={saltOkunur} className="space-y-4">
          {rol.id && <input type="hidden" name="id" value={rol.id} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <Alan etiket="Rol adı" ad="ad" hata={hatalar.ad}>
              <Girdi name="ad" defaultValue={rol.ad} />
            </Alan>
            <Alan etiket="Açıklama" ad="aciklama">
              <Girdi name="aciklama" defaultValue={rol.aciklama} />
            </Alan>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-4">Modül</th>
                  {Object.values(eylemler).map((e) => <th key={e} className="px-2 py-2 text-center">{e}</th>)}
                </tr>
              </thead>
              <tbody>
                {Object.entries(moduller).map(([m, ad]) => (
                  <tr key={m} className="border-t">
                    <td className="py-2 pr-4">{ad}</td>
                    {Object.keys(eylemler).map((e) => (
                      <td key={e} className="px-2 py-2 text-center">
                        <input type="checkbox" name="izin" value={`${m}:${e}`} defaultChecked={rol.izinler.includes(`${m}:${e}`)} aria-label={`${ad} ${eylemler[e]}`} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!saltOkunur && <GonderDugmesi>{rol.id ? "Kaydet" : "Rol oluştur"}</GonderDugmesi>}
        </fieldset>
      )}
    </IslemFormu>
  );
}
