"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Check } from "lucide-react";
import type { FirmaTemasi } from "@/db/schema";
import { CAM_VARSAYILAN, HAZIR_TEMALAR, YAZI_TIPLERI, temaCss } from "@/lib/tema";
import { Alan, Dugme, Girdi, Kart, MetinAlani, Rozet, Secim, Uyari } from "@/components/ui";
import { temaEylemi } from "../eylemler";

export function TemaDuzenleyici({ baslangic, saltOkunur }: { baslangic: FirmaTemasi; saltOkunur: boolean }) {
  const [t, setT] = useState<FirmaTemasi>({ hazirTema: "okyanus", koseYaricapi: 10, yaziTipi: "sistem", varsayilanMod: "sistem", yogunluk: "rahat", ...baslangic });
  const [mesaj, setMesaj] = useState<{ ok: boolean; metin: string } | null>(null);
  const [bekliyor, baslat] = useTransition();
  const router = useRouter();
  const { setTheme } = useTheme();
  const guncelle = (p: Partial<FirmaTemasi>) => setT((x) => ({ ...x, ...p }));
  const cam = { ...CAM_VARSAYILAN, ...t.cam };
  const camGuncelle = (p: Partial<NonNullable<FirmaTemasi["cam"]>>) => setT((x) => ({ ...x, cam: { ...CAM_VARSAYILAN, ...x.cam, ...p } }));

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {/* Canlı önizleme: seçilen tema yalnızca bu sayfada anında uygulanır */}
      <style dangerouslySetInnerHTML={{ __html: temaCss(t) }} />
      <Kart className="space-y-5 p-5">
        <fieldset disabled={saltOkunur} className="space-y-5">
          <div>
            <p className="mb-2 text-sm font-medium">Görünüm</p>
            <div className="grid grid-cols-2 gap-2">
              {([
                ["duz", "Düz", "Klasik, sade kartlar"],
                ["cam", "Cam", "Buzlu cam kartlar, ışıklı zemin"],
              ] as const).map(([kod, ad, aciklama]) => {
                const secili = (t.gorunum ?? "duz") === kod;
                return (
                  <button
                    key={kod}
                    type="button"
                    aria-pressed={secili}
                    onClick={() =>
                      guncelle(
                        kod === "cam"
                          ? { gorunum: "cam", cam: { ...CAM_VARSAYILAN, ...t.cam }, varsayilanMod: t.varsayilanMod === "sistem" ? "koyu" : t.varsayilanMod }
                          : { gorunum: "duz" },
                      )
                    }
                    className={`relative overflow-hidden rounded-lg border p-3 text-left text-sm transition hover:bg-accent ${secili ? "ring-2 ring-primary" : ""}`}
                  >
                    {kod === "cam" && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute -right-6 -top-6 h-16 w-16 rounded-full opacity-60 blur-xl"
                        style={{ background: "var(--primary)" }}
                      />
                    )}
                    <span className="relative flex items-center gap-1 font-medium">
                      {secili && <Check className="h-4 w-4 text-primary" />}
                      {ad}
                    </span>
                    <span className="relative mt-0.5 block text-xs text-muted-foreground">{aciklama}</span>
                  </button>
                );
              })}
            </div>
            {t.gorunum === "cam" && (
              <div className="mt-3 grid gap-3 rounded-lg border p-3 sm:grid-cols-3">
                <Alan etiket={`Bulanıklık: ${cam.bulaniklik}px`}>
                  <input type="range" min={0} max={40} value={cam.bulaniklik} onChange={(e) => camGuncelle({ bulaniklik: Number(e.target.value) })} className="w-full accent-[var(--primary)]" />
                </Alan>
                <Alan etiket={`Saydamlık: %${cam.opaklik}`}>
                  <input type="range" min={2} max={30} value={cam.opaklik} onChange={(e) => camGuncelle({ opaklik: Number(e.target.value) })} className="w-full accent-[var(--primary)]" />
                </Alan>
                <Alan etiket={`Doygunluk: %${cam.doygunluk}`}>
                  <input type="range" min={100} max={200} step={5} value={cam.doygunluk} onChange={(e) => camGuncelle({ doygunluk: Number(e.target.value) })} className="w-full accent-[var(--primary)]" />
                </Alan>
                <div className="sm:col-span-3">
                  <Alan etiket="Arka plan fotoğrafı (isteğe bağlı, https://)">
                    <Girdi
                      value={cam.arkaPlanUrl ?? ""}
                      onChange={(e) => camGuncelle({ arkaPlanUrl: e.target.value || undefined })}
                      placeholder="https://…/ofis.jpg — boş bırakırsanız renkli ışık zemini kullanılır"
                    />
                  </Alan>
                </div>
                <p className="text-xs text-muted-foreground sm:col-span-3">Cam görünümü koyu modda en iyi sonucu verir. Bakır ve Buz temaları bu görünüm için hazırlandı.</p>
              </div>
            )}
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Hazır temalar</p>
            <div className="grid grid-cols-5 gap-2">
              {Object.entries(HAZIR_TEMALAR).map(([kod, h]) => (
                <button
                  key={kod}
                  type="button"
                  onClick={() => guncelle({ hazirTema: kod, anaRenk: undefined })}
                  className="flex flex-col items-center gap-1 rounded-lg border p-2 text-xs hover:bg-accent"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-full" style={{ background: h.anaRenk }}>
                    {t.hazirTema === kod && !t.anaRenk && <Check className="h-4 w-4 text-white" />}
                  </span>
                  {h.ad}
                </button>
              ))}
            </div>
          </div>
          <Alan etiket="Özel ana renk">
            <div className="flex gap-2">
              <input
                type="color"
                className="h-10 w-14 cursor-pointer rounded border"
                value={t.anaRenk ?? HAZIR_TEMALAR[t.hazirTema ?? "okyanus"]?.anaRenk ?? "#2563eb"}
                onChange={(e) => guncelle({ anaRenk: e.target.value })}
                aria-label="Ana renk seçici"
              />
              <Girdi value={t.anaRenk ?? ""} placeholder="#2563eb" onChange={(e) => guncelle({ anaRenk: e.target.value || undefined })} />
            </div>
          </Alan>
          <Alan etiket={`Köşe yuvarlaklığı: ${t.koseYaricapi}px`}>
            <input type="range" min={0} max={20} value={t.koseYaricapi ?? 10} onChange={(e) => guncelle({ koseYaricapi: Number(e.target.value) })} className="w-full accent-[var(--primary)]" />
          </Alan>
          <div className="grid gap-4 sm:grid-cols-3">
            <Alan etiket="Yazı tipi">
              <Secim value={t.yaziTipi} onChange={(e) => guncelle({ yaziTipi: e.target.value as FirmaTemasi["yaziTipi"] })}>
                {Object.entries(YAZI_TIPLERI).map(([k, y]) => <option key={k} value={k}>{y.ad}</option>)}
              </Secim>
            </Alan>
            <Alan etiket="Yoğunluk">
              <Secim value={t.yogunluk} onChange={(e) => guncelle({ yogunluk: e.target.value as FirmaTemasi["yogunluk"] })}>
                <option value="rahat">Rahat</option>
                <option value="sikisik">Sıkışık</option>
              </Secim>
            </Alan>
            <Alan etiket="Varsayılan mod">
              <Secim value={t.varsayilanMod} onChange={(e) => guncelle({ varsayilanMod: e.target.value as FirmaTemasi["varsayilanMod"] })}>
                <option value="sistem">Sistem</option>
                <option value="acik">Açık</option>
                <option value="koyu">Koyu</option>
              </Secim>
            </Alan>
          </div>
          <Alan etiket="Logo adresi (https://)">
            <Girdi value={t.logoUrl ?? ""} onChange={(e) => guncelle({ logoUrl: e.target.value || undefined })} placeholder="https://…/logo.svg" />
          </Alan>
          <details>
            <summary className="cursor-pointer text-sm font-medium">Gelişmiş: özel CSS</summary>
            <MetinAlani
              className="mt-2 font-mono text-xs"
              rows={6}
              value={t.ozelCss ?? ""}
              onChange={(e) => guncelle({ ozelCss: e.target.value })}
              placeholder={":root { --sidebar: #f8fafc; }\n.dark { --background: #0b1220; }"}
            />
            <p className="mt-1 text-xs text-muted-foreground">CSS değişkenleriyle tüm renkleri değiştirebilirsiniz (--background, --sidebar, --border…).</p>
          </details>
          {mesaj && <Uyari tur={mesaj.ok ? "basari" : "hata"}>{mesaj.metin}</Uyari>}
          <div className="flex gap-2">
            <Dugme
              type="button"
              disabled={bekliyor}
              onClick={() =>
                baslat(async () => {
                  const r = await temaEylemi(t);
                  setMesaj({ ok: r.ok, metin: r.mesaj ?? Object.values(r.hatalar ?? {})[0]?.[0] ?? "" });
                  if (r.ok) {
                    if (t.varsayilanMod === "acik") setTheme("light");
                    else if (t.varsayilanMod === "koyu") setTheme("dark");
                    router.refresh();
                  }
                })
              }
            >
              Kaydet
            </Dugme>
            <Dugme type="button" tur="cerceve" onClick={() => setT({ hazirTema: "okyanus", koseYaricapi: 10, yaziTipi: "sistem", varsayilanMod: "sistem", yogunluk: "rahat" })}>
              Varsayılana dön
            </Dugme>
          </div>
        </fieldset>
      </Kart>

      <div className="space-y-4">
        <p className="text-sm font-medium text-muted-foreground">Önizleme</p>
        <Kart className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            {t.logoUrl ? <img src={t.logoUrl} alt="" className="h-8" /> : <span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-primary-foreground">A</span>}
            <span className="font-semibold">Firma Adı</span>
            <Rozet className="ml-auto">Pro</Rozet>
          </div>
          <div className="flex flex-wrap gap-2">
            <Dugme type="button">Ana düğme</Dugme>
            <Dugme type="button" tur="cerceve">Çerçeveli</Dugme>
            <Dugme type="button" tur="ikincil">İkincil</Dugme>
          </div>
          <Girdi placeholder="Örnek giriş alanı" />
          <Uyari>Bu bir bilgi kutusudur.</Uyari>
          <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full w-2/3 bg-primary" /></div>
        </Kart>
      </div>
    </div>
  );
}
