"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KANAL_KODLARI } from "@/modules/eticaret/kodlar";
import { PlanGunu } from "./plan-gunu";
import { tl } from "@/lib/para";
type Filtre = { ara: string; kanal: string; durum: string; gun: string };
const alanlar = {
  gun: "Planlanan kargo günü",
  kanal: "Kanal",
  durum: "Durum",
  musteri: "Müşteri",
  takip: "Takip no",
  toplam: "Sipariş tutarı",
  kaynak: "Kesinti kaynağı",
};
type Alan = keyof typeof alanlar;
type Gorunum = { ad: string; filtre: Filtre; sutun: Alan[] };
type Satir = {
  id: string;
  gun: string | null;
  esid: string | null;
  no: string;
  erp: string;
  kanal: string;
  durum: string;
  musteri: string;
  takip: string | null;
  toplam: number;
  kaynak: string;
};
const durumlar: Record<string, string> = {
  bekliyor: "Hazırlanacak",
  toplandi: "Toplandı",
  paketlendi: "Paketlendi",
  kargolandi: "Kargolandı",
  taslak: "Taslak",
  onaylandi: "Onaylandı",
  donusturuldu: "Dönüştürüldü",
  iptal: "İptal",
};
export function Masa({
  filtre,
  yaz,
  rows,
  kimlik,
  taban,
}: {
  yaz: boolean;
  filtre: Filtre;
  rows: Satir[];
  kimlik: string;
  taban: string;
}) {
  const [f, set] = useState(filtre),
    [ad, setAd] = useState(""),
    [liste, kayit] = useState<Gorunum[]>([]),
    [sutun, sec] = useState<Alan[]>(Object.keys(alanlar) as Alan[]),
    [mesaj, bildir] = useState("");
  const router = useRouter(),
    key = "siparis-masasi:" + kimlik;
  useEffect(() => {
    try {
      kayit(JSON.parse(localStorage.getItem(key) ?? "[]"));
      const a = localStorage.getItem(key + ":sutun");
      if (a) sec(JSON.parse(a));
    } catch {}
  }, [key]);
  function sutunlar(v: Alan[]) {
    sec(v);
    localStorage.setItem(key + ":sutun", JSON.stringify(v));
  }
  function kaydet(v: Gorunum[]) {
    localStorage.setItem(key, JSON.stringify(v));
    kayit(v);
  }
  function uygula(v: Filtre) {
    set(v);
    router.push(taban + "/siparis-masasi?" + new URLSearchParams(v));
  }
  const inp = "rounded-md border bg-background p-2 text-sm";
  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          uygula(f);
        }}
        className="flex flex-wrap items-end gap-2 rounded-xl border p-4"
      >
        <label className="grid flex-1 gap-1 text-sm">
          Sipariş, müşteri, takip no, barkod veya stok kodu
          <input
            className={inp}
            value={f.ara}
            maxLength={150}
            onChange={(e) => set({ ...f, ara: e.target.value })}
          />
        </label>
        <label>
          Kanal
          <select
            className={inp}
            value={f.kanal}
            onChange={(e) => set({ ...f, kanal: e.target.value })}
          >
            <option value="">Tümü</option>
            {["vitrin", ...KANAL_KODLARI].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Durum
          <select
            className={inp}
            value={f.durum}
            onChange={(e) => set({ ...f, durum: e.target.value })}
          >
            <option value="">Tümü</option>
            {Object.entries(durumlar).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={f.gun === "bugun"}
            onChange={(e) =>
              set({ ...f, gun: e.target.checked ? "bugun" : "" })
            }
          />{" "}
          Bugün kargoya çıkacaklar
        </label>
        <button className={inp}>Ara</button>
      </form>
      <details className="rounded-xl border p-3">
        <summary className="cursor-pointer">
          Sütunlar ve kayıtlı görünümler
        </summary>
        <div className="my-3 flex flex-wrap gap-3">
          {(Object.keys(alanlar) as Alan[]).map((a) => (
            <label key={a}>
              <input
                type="checkbox"
                checked={sutun.includes(a)}
                onChange={(e) =>
                  sutunlar(
                    e.target.checked
                      ? [...sutun, a]
                      : sutun.filter((x) => x !== a),
                  )
                }
              />{" "}
              {alanlar[a]}
            </label>
          ))}
        </div>
        <input
          className={inp}
          aria-label="Görünüm adı"
          placeholder="Görünüm adı"
          maxLength={60}
          value={ad}
          onChange={(e) => setAd(e.target.value)}
        />
        <button
          disabled={!ad.trim()}
          className={inp}
          onClick={() => {
            kaydet([
              ...liste.filter((v) => v.ad !== ad.trim()),
              { ad: ad.trim(), filtre: f, sutun },
            ]);
            setAd("");
            bildir("Görünüm bu tarayıcıya kaydedildi.");
          }}
        >
          Görünümü kaydet
        </button>
        <span role="status">{mesaj}</span>
      </details>
      <div className="flex flex-wrap gap-2">
        {liste.map((v) => (
          <span key={v.ad} className={inp}>
            <button
              onClick={() => {
                sutunlar(v.sutun);
                uygula(v.filtre);
              }}
            >
              {v.ad}
            </button>{" "}
            <button
              aria-label={v.ad + " görünümünü sil"}
              onClick={() => kaydet(liste.filter((x) => x.ad !== v.ad))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted">
            <tr>
              <th className="p-3">Sipariş</th>
              {sutun.map((a) => (
                <th key={a} className="p-3">
                  {alanlar[a]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.kanal + r.id} className="border-t">
                <td className="p-3">
                  <Link
                    className="underline"
                    href={taban + "/belgeler/" + r.id}
                  >
                    {r.no}
                  </Link>
                </td>
                {sutun.map((a) => (
                  <td key={a} className="p-3">
                    {a === "gun" ? (
                      r.esid && yaz ? (
                        <PlanGunu
                          key={r.id + (r.gun ?? "")}
                          id={r.esid}
                          gun={r.gun}
                        />
                      ) : (
                        (r.gun ?? "—")
                      )
                    ) : a === "toplam" ? (
                      tl(r.toplam)
                    ) : a === "kaynak" ? (
                      r.kaynak === "gercek" ? (
                        "Hakediş kaydıyla doğrulandı"
                      ) : r.kaynak === "vitrin" ? (
                        "Mağaza kaydı"
                      ) : (
                        "Tahmini"
                      )
                    ) : a === "durum" ? (
                      (durumlar[r.durum] ?? r.durum)
                    ) : (
                      (r[a] ?? "—")
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="p-5">Bu filtrelerle sipariş bulunamadı.</p>
        )}
      </div>
    </div>
  );
}
