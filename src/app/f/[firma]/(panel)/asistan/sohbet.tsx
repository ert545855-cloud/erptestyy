"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Camera, Loader2, Send, Sparkles } from "lucide-react";
import { Dugme, Kart, Uyari } from "@/components/ui";
import { cn } from "@/lib/utils";
import { asistanSorEylemi, fisOkuEylemi } from "./eylemler";

type Satir = { rol: "user" | "assistant"; metin: string; baglanti?: { yol: string; etiket: string } };
type Gecmis = { role: "user" | "assistant"; content: string }[];

/** **kalın** ve madde işaretlerini güvenli biçimde (HTML'siz) gösterir */
function Metin({ metin }: { metin: string }) {
  const satir = (s: string, i: number) => (
    <span key={i}>
      {s.split(/(\*\*[^*]+\*\*)/g).map((p, j) => (p.startsWith("**") && p.endsWith("**") ? <strong key={j}>{p.slice(2, -2)}</strong> : p))}
    </span>
  );
  const bloklar: React.ReactNode[] = [];
  let liste: string[] = [];
  const listeyiBosalt = () => {
    if (liste.length) bloklar.push(<ul key={bloklar.length} className="my-1 list-disc space-y-0.5 pl-5">{liste.map((x, i) => <li key={i}>{satir(x, i)}</li>)}</ul>);
    liste = [];
  };
  for (const s of metin.split("\n")) {
    const m = s.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (m) liste.push(m[1]!);
    else {
      listeyiBosalt();
      const b = s.replace(/^#+\s*/, "");
      if (b.trim()) bloklar.push(<p key={bloklar.length} className={s.startsWith("#") ? "font-semibold" : undefined}>{satir(b, 0)}</p>);
    }
  }
  listeyiBosalt();
  return <div className="space-y-1.5">{bloklar}</div>;
}

/** Telefon fotoğraflarını gönderimden önce küçültür (en uzun kenar 2000 px, JPEG) */
async function kucult(dosya: File): Promise<File> {
  if (!dosya.type.startsWith("image/") || dosya.size < 1_500_000) return dosya;
  try {
    const bmp = await createImageBitmap(dosya);
    const oran = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * oran);
    c.height = Math.round(bmp.height * oran);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], "fis.jpg", { type: "image/jpeg" }) : dosya;
  } catch {
    return dosya;
  }
}

export function Sohbet({ taban, oneriler, fisIzni }: { taban: string; oneriler: string[]; fisIzni: boolean }) {
  const [satirlar, setSatirlar] = useState<Satir[]>([]);
  const [gecmis, setGecmis] = useState<Gecmis>([]);
  const [soru, setSoru] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [bekliyor, baslat] = useTransition();
  const son = useRef<HTMLDivElement>(null);
  const dosyaRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    son.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [satirlar, bekliyor]);

  const sor = (metin: string) => {
    const q = metin.trim();
    if (!q || bekliyor) return;
    setHata(null);
    setSoru("");
    setSatirlar((s) => [...s, { rol: "user", metin: q }]);
    baslat(async () => {
      const r = await asistanSorEylemi(gecmis, q);
      if (!r.ok) {
        setHata(r.mesaj);
        return;
      }
      setGecmis(r.gecmis.map((m) => ({ role: m.role, content: typeof m.content === "string" ? m.content : "" })));
      setSatirlar((s) => [...s, { rol: "assistant", metin: r.yanit }]);
    });
  };

  const fisGonder = (dosya: File | undefined) => {
    if (!dosya || bekliyor) return;
    setHata(null);
    setSatirlar((s) => [...s, { rol: "user", metin: `📎 ${dosya.name} — fiş/fatura okunuyor` }]);
    baslat(async () => {
      const fd = new FormData();
      fd.set("dosya", await kucult(dosya));
      const r = await fisOkuEylemi(fd);
      if (dosyaRef.current) dosyaRef.current.value = "";
      if (!r.ok) {
        setHata(r.mesaj);
        return;
      }
      setSatirlar((s) => [...s, { rol: "assistant", metin: r.mesaj, baglanti: { yol: `${taban}/belgeler/${r.belgeId}`, etiket: "Taslağı aç" } }]);
    });
  };

  return (
    <Kart className="flex min-h-[60vh] flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {satirlar.length === 0 && (
          <div className="py-6 text-center">
            <Sparkles className="mx-auto mb-2 h-8 w-8 text-primary" />
            <p className="mb-4 text-sm text-muted-foreground">Örneğin şunları sorabilirsiniz:</p>
            <div className="flex flex-wrap justify-center gap-2">
              {oneriler.map((o) => (
                <button key={o} type="button" onClick={() => sor(o)} className="rounded-full border px-3 py-1.5 text-sm hover:bg-accent">
                  {o}
                </button>
              ))}
            </div>
            {fisIzni && <p className="mt-6 text-xs text-muted-foreground">Kamera düğmesiyle fiş ya da fatura fotoğrafı yükleyin; taslak alış faturası hazırlansın.</p>}
          </div>
        )}
        {satirlar.map((s, i) => (
          <div key={i} className={cn("flex", s.rol === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] rounded-2xl px-4 py-2.5 text-sm", s.rol === "user" ? "bg-primary text-primary-foreground" : "bg-muted")}>
              {s.rol === "assistant" ? <Metin metin={s.metin} /> : s.metin}
              {s.baglanti && (
                <Link href={s.baglanti.yol} className="mt-2 inline-block font-medium text-primary underline">
                  {s.baglanti.etiket}
                </Link>
              )}
            </div>
          </div>
        ))}
        {bekliyor && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Düşünüyor…
          </div>
        )}
        {hata && <Uyari tur="hata">{hata}</Uyari>}
        <div ref={son} />
      </div>
      <form
        className="flex items-end gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          sor(soru);
        }}
      >
        {fisIzni && (
          <>
            <input ref={dosyaRef} type="file" accept="image/*,application/pdf" capture="environment" className="hidden" onChange={(e) => fisGonder(e.target.files?.[0])} />
            <Dugme type="button" tur="cerceve" boyut="ikon" className="h-10 w-10 shrink-0" title="Fiş/fatura yükle" disabled={bekliyor} onClick={() => dosyaRef.current?.click()}>
              <Camera className="h-4 w-4" />
            </Dugme>
          </>
        )}
        <textarea
          value={soru}
          onChange={(e) => setSoru(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sor(soru);
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder="Bir soru yazın…"
          className="min-h-10 flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Dugme type="submit" boyut="ikon" className="h-10 w-10 shrink-0" disabled={bekliyor || !soru.trim()} title="Gönder">
          <Send className="h-4 w-4" />
        </Dugme>
      </form>
    </Kart>
  );
}
