"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Alan, Dugme, Girdi, Secim, Uyari } from "@/components/ui";
import { transferEylemi } from "../urunler/eylemler";

export function TransferFormu({
  depolar,
  urunler,
}: {
  depolar: { id: string; ad: string }[];
  urunler: { id: string; ad: string; stokKodu: string }[];
}) {
  const router = useRouter();
  const [kaynak, setKaynak] = useState(depolar[0]?.id ?? "");
  const [hedef, setHedef] = useState(depolar[1]?.id ?? "");
  const [aciklama, setAciklama] = useState("");
  const [satirlar, setSatirlar] = useState([{ urunId: "", miktar: "" }]);
  const [mesaj, setMesaj] = useState<{ ok: boolean; metin: string } | null>(null);
  const [bekliyor, baslat] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        baslat(async () => {
          const r = await transferEylemi({
            kaynakDepoId: kaynak,
            hedefDepoId: hedef,
            aciklama,
            satirlar: satirlar.filter((s) => s.urunId),
          });
          setMesaj({ ok: r.ok, metin: r.mesaj ?? (r.hatalar ? Object.values(r.hatalar)[0]?.[0] ?? "" : "") });
          if (r.ok) {
            setSatirlar([{ urunId: "", miktar: "" }]);
            router.refresh();
          }
        });
      }}
    >
      {mesaj && <Uyari tur={mesaj.ok ? "basari" : "hata"}>{mesaj.metin}</Uyari>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Alan etiket="Kaynak depo">
          <Secim value={kaynak} onChange={(e) => setKaynak(e.target.value)}>
            {depolar.map((d) => <option key={d.id} value={d.id}>{d.ad}</option>)}
          </Secim>
        </Alan>
        <Alan etiket="Hedef depo">
          <Secim value={hedef} onChange={(e) => setHedef(e.target.value)}>
            {depolar.map((d) => <option key={d.id} value={d.id}>{d.ad}</option>)}
          </Secim>
        </Alan>
      </div>
      {satirlar.map((s, i) => (
        <div key={i} className="flex gap-2">
          <Secim
            value={s.urunId}
            onChange={(e) => setSatirlar((x) => x.map((y, j) => (j === i ? { ...y, urunId: e.target.value } : y)))}
          >
            <option value="">Ürün seçin…</option>
            {urunler.map((u) => <option key={u.id} value={u.id}>{u.ad} ({u.stokKodu})</option>)}
          </Secim>
          <Girdi
            className="w-28"
            inputMode="decimal"
            placeholder="Miktar"
            value={s.miktar}
            onChange={(e) => setSatirlar((x) => x.map((y, j) => (j === i ? { ...y, miktar: e.target.value } : y)))}
          />
          <Dugme type="button" tur="hayalet" boyut="ikon" aria-label="Satırı sil" onClick={() => setSatirlar((x) => x.filter((_, j) => j !== i))}>
            <Trash2 />
          </Dugme>
        </div>
      ))}
      <Dugme type="button" tur="cerceve" boyut="kucuk" onClick={() => setSatirlar((x) => [...x, { urunId: "", miktar: "" }])}>
        <Plus /> Satır ekle
      </Dugme>
      <Alan etiket="Açıklama">
        <Girdi value={aciklama} onChange={(e) => setAciklama(e.target.value)} />
      </Alan>
      <Dugme type="submit" disabled={bekliyor}>Transferi kaydet</Dugme>
    </form>
  );
}
