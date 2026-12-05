"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Esleme } from "@/modules/magaza/tedarik/katalog-dosyasi";
import { katalogAktar } from "./actions";
const varsayilan: Esleme = {
  kod: "SKU",
  fiyat: "Fiyat",
  stok: "Stok",
  satir: "Urun",
  ayrac: ";",
  doviz: "TRY",
  kur: 1,
};
export function Aktarim({
  kaynaklar,
}: {
  kaynaklar: { ad: string; esleme: Esleme }[];
}) {
  const router = useRouter();
  const [ad, setAd] = useState(""),
    [e, setE] = useState(varsayilan),
    [onay, setOnay] = useState(false),
    [bekle, setBekle] = useState(false);
  const [son, setSon] = useState<{
    hatalar?: { kod: string; fiyat: string; stok: string; neden: string }[];
    esleme?: Esleme;
    mesaj: string;
    satirlar: { kod: string; degisim: string }[];
  }>({ mesaj: "", satirlar: [] });
  return (
    <>
      <p>
        Türkiye’deki tedarikçinizden aldığınız CSV veya XML dosyasını yükleyin.
        Stok kodu ERP ürünleriyle eşleştirilir. Maliyet için KDV hariç birim
        alış fiyatını seçin.
      </p>
      <form
        className="isletme-kart"
        onChange={() => setOnay(false)}
        onSubmit={async (ev) => {
          ev.preventDefault();
          const fd = new FormData(ev.currentTarget);
          fd.set("islem", onay ? "uygula" : "onizle");
          setBekle(true);
          try {
            const r = await katalogAktar(fd);
            setSon(r);
            if (onay) router.refresh();
            setOnay(!onay && r.mesaj.startsWith("Önizleme"));
          } catch {
            setSon({ mesaj: "Dosya gönderilemedi.", satirlar: [] });
          } finally {
            setBekle(false);
          }
        }}
      >
        <fieldset disabled={bekle}>
          <label>
            Kayıtlı eşleme
            <select
              defaultValue=""
              onChange={(ev) => {
                const s = kaynaklar.find((x) => x.ad === ev.target.value);
                setAd(s?.ad ?? "");
                setE(s?.esleme ?? varsayilan);
              }}
            >
              <option value="">Yeni kaynak</option>
              {kaynaklar.map((s) => (
                <option key={s.ad}>{s.ad}</option>
              ))}
            </select>
          </label>
          <label>
            Tedarikçi adı
            <input
              name="ad"
              value={ad}
              onChange={(ev) => setAd(ev.target.value)}
              required
              maxLength={100}
            />
          </label>
          <label>
            Katalog dosyası
            <input type="file" name="dosya" accept=".xml,.csv" required />
          </label>
          {(
            [
              ["kod", "Ürün kodu alanı"],
              ["fiyat", "Fiyat alanı"],
              ["stok", "Stok alanı"],
              ["satir", "XML ürün etiketi"],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                name={key}
                value={e[key]}
                required={key !== "satir"}
                onChange={(ev) => setE({ ...e, [key]: ev.target.value })}
              />
            </label>
          ))}
          <label>Yeni ürünler için ürün adı sütunu (isteğe bağlı)
            <input name="urunAdi" maxLength={80} value={e.urunAdi??""} onChange={ev=>setE({...e,urunAdi:ev.target.value})}/></label>
          <label><input type="checkbox" name="yenileriAc"/> Eşleşmeyen stok kodlarını ürün adıyla taslak olarak ekle</label>
          <label>Tedarikçinin bildirdiği gönderim süresi<input name="gonderim" maxLength={80} placeholder="Örn. 2–3 iş günü" value={e.gonderim??""} onChange={ev=>setE({...e,gonderim:ev.target.value})}/></label>
          <label>
            CSV ayırıcı
            <select
              name="ayrac"
              value={e.ayrac}
              onChange={(ev) =>
                setE({ ...e, ayrac: ev.target.value as Esleme["ayrac"] })
              }
            >
              <option value=";">Noktalı virgül</option>
              <option value=",">Virgül</option>
              <option value="tab">Sekme</option>
            </select>
          </label>
          <label>
            Para birimi
            <select
              name="doviz"
              value={e.doviz}
              onChange={(ev) =>
                setE({ ...e, doviz: ev.target.value as Esleme["doviz"] })
              }
            >
              {["TRY", "USD", "EUR"].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            1 birimin TL karşılığı
            <input
              name="kur"
              type="number"
              step="any"
              min=".0001"
              required
              readOnly={e.doviz === "TRY"}
              value={e.doviz === "TRY" ? 1 : e.kur}
              onChange={(ev) => setE({ ...e, kur: Number(ev.target.value) })}
            />
          </label>
          <button>
            {bekle
              ? "İşleniyor…"
              : onay
                ? "Eşlemeyi kaydet ve aktar"
                : "Değişiklikleri önizle"}
          </button>
        </fieldset>
      </form>
      <p role="status">{son.mesaj}</p>
      {!!son.hatalar?.length && son.esleme && (
        <>
          <ul>
            {son.hatalar.slice(0, 10).map((h, i) => (
              <li key={i}>
                {h.kod || "Boş kod"} · {h.neden}
              </li>
            ))}
          </ul>
          <button
            onClick={() => {
              const e = son.esleme!;
              const ay = e.ayrac === "tab" ? "\t" : e.ayrac;
              const alan = (v: string) =>
                '"' +
                (/^[=+@\-\t\r]/.test(v) ? "'" : "") +
                v.replaceAll('"', '""') +
                '"';
              const csv = [
                [e.kod, e.fiyat, e.stok],
                ...son.hatalar!.map((h) => [h.kod, h.fiyat, h.stok]),
              ]
                .map((row) => row.map(alan).join(ay))
                .join("\r\n");
              const u = URL.createObjectURL(
                new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
              );
              const a = document.createElement("a");
              a.href = u;
              a.download = "duzeltilecek-urunler.csv";
              a.click();
              setTimeout(() => URL.revokeObjectURL(u), 1000);
            }}
          >
            Düzeltilecek satırları indir
          </button>
          <small>
            Kod, fiyat ve stok alanlarını düzeltip aynı tedarikçi eşlemesiyle
            tekrar yükleyin.
          </small>
        </>
      )}
      {son.satirlar.map((r) => (
        <p key={r.kod}>
          <b>{r.kod}</b> · {r.degisim}
        </p>
      ))}
    </>
  );
}
