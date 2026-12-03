/**
 * Tanıtım sitesinin görselleri: elde boyanmış seramik çizimleri ve ürün ekranı sahneleri.
 * Hepsi SVG/HTML — dış görsel yüklemez, koyu modda da okunur.
 */
import { Check, Lock, ShoppingBag, Truck, FileText, Boxes, Search } from "lucide-react";

const L = "#1c1f4a";
const T = "#0e7c72";
const TA = "#5cc8bb";
const S = "#f2a93b";
const G = "#d9475c";

export function Kupa({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <ellipse cx="58" cy="104" rx="36" ry="5" fill={L} opacity=".12" />
      <path d="M88 44c14 0 18 8 18 16s-6 18-20 18" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
      <path d="M88 44c14 0 18 8 18 16s-6 18-20 18" fill="none" stroke={T} strokeWidth="4" strokeLinecap="round" />
      <path d="M24 30h68v52c0 12-10 20-22 20H46c-12 0-22-8-22-20z" fill="#fff" stroke={L} strokeOpacity=".15" />
      <path d="M24 30h68v10H24z" fill={T} />
      {/* lale */}
      <path d="M58 92c0-14 0-22 0-30" stroke={T} strokeWidth="2.5" fill="none" />
      <path d="M58 76c-8-2-12-8-12-14 6 2 10 6 12 14zM58 80c8-2 12-8 12-14-6 2-10 6-12 14z" fill={T} />
      <path d="M50 54c0-8 4-12 8-14 4 2 8 6 8 14-2 4-5 6-8 6s-6-2-8-6z" fill={G} />
      <path d="M58 40v18" stroke="#fff" strokeOpacity=".5" strokeWidth="1.5" />
      <circle cx="36" cy="88" r="2.5" fill={S} />
      <circle cx="80" cy="88" r="2.5" fill={S} />
    </svg>
  );
}

export function Vazo({ className, acik }: { className?: string; /** koyu zemin için açık gövde */ acik?: boolean }) {
  const govde = acik ? "#f6f7fb" : L;
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <ellipse cx="60" cy="108" rx="26" ry="4" fill={L} opacity=".12" />
      <path d="M48 12h24v10c0 6 18 16 18 40 0 22-12 42-30 42S30 84 30 62c0-24 18-34 18-40z" fill={govde} />
      <path d="M46 12h28" stroke={S} strokeWidth="4" strokeLinecap="round" />
      <path d="M34 54h52M32 74h56" stroke={S} strokeWidth="2" />
      {[40, 52, 64, 76].map((x) => (
        <path key={x} d={`M${x} 64l4-6 4 6-4 6z`} fill={acik ? T : TA} />
      ))}
      <path d="M60 82c-6 4-8 10-6 16M60 82c6 4 8 10 6 16" stroke={acik ? T : TA} strokeWidth="2" fill="none" />
      <circle cx="60" cy="40" r="6" fill={G} />
      <circle cx="60" cy="40" r="2.5" fill={S} />
    </svg>
  );
}

export function Tabak({ className }: { className?: string }) {
  const yaprak = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <circle cx="60" cy="62" r="50" fill={L} opacity=".1" />
      <circle cx="60" cy="58" r="50" fill="#fff" stroke={L} strokeOpacity=".12" />
      <circle cx="60" cy="58" r="44" fill="none" stroke={T} strokeWidth="3" />
      <circle cx="60" cy="58" r="38" fill="none" stroke={S} strokeWidth="1.5" strokeDasharray="3 4" />
      {yaprak.map((a) => (
        <g key={a} transform={`rotate(${a} 60 58)`}>
          <path d="M60 24c6 6 6 16 0 22-6-6-6-16 0-22z" fill={a % 90 === 0 ? T : TA} />
        </g>
      ))}
      <circle cx="60" cy="58" r="10" fill={G} />
      <circle cx="60" cy="58" r="4" fill={S} />
    </svg>
  );
}

const URUNLER = [
  { ad: "Lale desenli kupa", fiyat: "620 ₺", C: Kupa },
  { ad: "Rumi tabak, 24 cm", fiyat: "890 ₺", C: Tabak },
  { ad: "Lacivert vazo", fiyat: "1.450 ₺", C: Vazo },
];

/** Ana sayfa sahnesi: firmanın kendi alan adındaki mağaza + telefonda düşen sipariş */
export function MagazaSahnesi() {
  return (
    <div className="relative mx-auto w-full max-w-[560px] pb-16 sm:pb-10 lg:pr-10">
      <div className="sahne-tarayici overflow-hidden rounded-2xl border border-[color:var(--border)] bg-card shadow-[0_30px_60px_-20px_rgb(28_31_74/0.35)]">
        <div className="flex items-center gap-2 border-b border-[color:var(--border)] bg-[color:var(--porselen)] px-3 py-2">
          <span className="flex gap-1.5">
            <i className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
            <i className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
            <i className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          </span>
          <span className="mx-auto flex items-center gap-1.5 rounded-md bg-card px-3 py-1 text-xs text-muted-foreground">
            <Lock className="h-3 w-3 text-[color:var(--turkuaz)]" /> ayselseramik.com
          </span>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="baslik text-lg font-bold">Aysel Seramik</span>
          <span className="hidden gap-4 text-xs text-muted-foreground sm:flex">
            <span>Kupalar</span>
            <span>Tabaklar</span>
            <span>Vazolar</span>
          </span>
          <span className="relative">
            <ShoppingBag className="h-5 w-5" />
            <b className="absolute -right-2 -top-2 grid h-4 w-4 place-items-center rounded-full bg-[color:var(--gul)] text-[10px] text-white">2</b>
          </span>
        </div>
        <div className="cini mx-4 flex items-center gap-4 overflow-hidden rounded-xl px-5 py-4 text-white">
          <div className="min-w-0 flex-1">
            <p className="baslik text-xl font-bold leading-tight sm:text-2xl">Kütahya&apos;dan, elde boyanmış</p>
            <p className="mt-1 text-xs text-white/75">Kargo 2 günde kapında</p>
          </div>
          <Tabak className="h-20 w-20 shrink-0 drop-shadow-lg sm:h-24 sm:w-24" />
        </div>
        <div className="grid grid-cols-3 gap-3 p-4">
          {URUNLER.map(({ ad, fiyat, C }) => (
            <div key={ad}>
              <div className="grid aspect-square place-items-center rounded-lg bg-[color:var(--porselen)]">
                <C className="h-[70%] w-[70%]" />
              </div>
              <p className="mt-1.5 truncate text-[11px] font-medium sm:text-xs">{ad}</p>
              <p className="text-[11px] text-muted-foreground sm:text-xs">{fiyat}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="sahne-telefon absolute -bottom-2 right-0 w-[54%] max-w-[220px] sm:w-[46%] rounded-[2rem] border-[6px] border-[color:var(--murekkep)] bg-[color:var(--murekkep)] shadow-[0_30px_50px_-15px_rgb(28_31_74/0.55)] sm:right-[-8px]">
        <div className="overflow-hidden rounded-[1.5rem] bg-[color:var(--porselen)] p-2.5 text-[color:var(--murekkep)] dark:text-[#eef0fb]">
          <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-[color:var(--murekkep)]/20" />
          <div className="sahne-bildirim rounded-xl bg-card p-2.5 shadow-sm">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold text-[color:var(--gul)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--gul)]" /> Yeni sipariş #1042
            </p>
            <p className="mt-1 text-xs font-semibold leading-snug">2 × Lale desenli kupa</p>
            <p className="text-[11px] text-muted-foreground">Toplam 1.240 ₺, kartla ödendi</p>
          </div>
          <ul className="mt-2 space-y-1.5 text-[10.5px]">
            {[
              { ikon: Boxes, m: "Stok 18'den 16'ya düştü" },
              { ikon: FileText, m: "e-Arşiv fatura kesildi" },
              { ikon: Truck, m: "Tedarikçiye iletildi" },
            ].map((a, i) => (
              <li key={a.m} className="sahne-adim flex items-center gap-1.5 rounded-lg bg-card px-2 py-1.5" style={{ "--i": i } as React.CSSProperties}>
                <a.ikon className="h-3.5 w-3.5 shrink-0 text-[color:var(--turkuaz)] dark:text-[color:var(--turkuaz-acik)]" />
                <span className="truncate">{a.m}</span>
                <Check className="ml-auto h-3 w-3 shrink-0 text-[color:var(--turkuaz)] dark:text-[color:var(--turkuaz-acik)]" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Alan adı arama kutusu görünümü (bento içinde) */
export function AlanAdiOrnegi() {
  const satirlar = [
    { ad: "ayselseramik.com", d: "Müsait", f: "520 ₺/yıl", ok: true },
    { ad: "ayselseramik.store", d: "Müsait", f: "190 ₺/yıl", ok: true },
    { ad: "aysel.com", d: "Alınmış", f: "", ok: false },
  ];
  return (
    <div className="rounded-xl border border-[color:var(--border)] bg-card p-3 text-sm">
      <div className="mb-2 flex items-center gap-2 rounded-lg bg-[color:var(--porselen)] px-3 py-2 text-muted-foreground">
        <Search className="h-4 w-4" /> ayselseramik
      </div>
      <ul className="divide-y divide-[color:var(--border)]">
        {satirlar.map((s) => (
          <li key={s.ad} className="flex items-center gap-2 py-2">
            <span className={s.ok ? "font-medium" : "text-muted-foreground line-through"}>{s.ad}</span>
            <span className={`ml-auto text-xs ${s.ok ? "text-[color:var(--turkuaz)] dark:text-[color:var(--turkuaz-acik)]" : "text-muted-foreground"}`}>{s.d}</span>
            {s.f && <span className="w-20 text-right text-xs tabular-nums text-muted-foreground">{s.f}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Giriş sayfası yan paneli: güne başlarken görülen özet */
export function GunOzeti() {
  const kalemler = [
    { a: "Bugünkü ciro", d: "18.420 ₺" },
    { a: "Sipariş", d: "23" },
    { a: "Kargoda", d: "9" },
  ];
  return (
    <div className="w-full max-w-sm rounded-2xl bg-white/95 p-5 text-[color:var(--murekkep)] shadow-2xl">
      <p className="text-sm text-[#5b5f86]">Günaydın Aysel Hanım, dünden bu yana:</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {kalemler.map((k) => (
          <div key={k.a} className="rounded-lg bg-[#f6f7fb] p-2">
            <p className="baslik text-lg font-bold tabular-nums">{k.d}</p>
            <p className="text-[11px] text-[#5b5f86]">{k.a}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3 rounded-lg border border-[#f2a93b]/50 bg-[#f2a93b]/10 p-2.5">
        <Kupa className="h-10 w-10 shrink-0" />
        <div className="min-w-0 text-xs">
          <p className="font-semibold">Lale desenli kupa azalıyor</p>
          <p className="text-[#5b5f86]">4 adet kaldı, tedarikçide 120 adet var</p>
        </div>
      </div>
    </div>
  );
}
