"use client";

import { useRef, useState } from "react";
import { GonderDugmesi, IslemFormu } from "@/components/istemci";
import { Alan, Dugme, Girdi, MetinAlani, Secim } from "@/components/ui";
import { suBakimEylemi, suDestekEylemi, suDuyuruEylemi, suKullaniciEylemi, suSikayetEylemi, suTanimlaEylemi } from "./eylemler";
import type { IslemSonucu } from "@/lib/islem";

/** Kullanıcı satırındaki işlemler: açılır küçük panel */
export function SuKullaniciIslemleri({ id, durum, ad }: { id: string; durum: string; ad: string }) {
  const [acik, setAcik] = useState<null | "uyar" | "askiya" | "yasakla" | "tanimla">(null);
  if (durum !== "active") {
    return (
      <IslemFormu eylem={suKullaniciEylemi}>
        {() => (
          <>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="islem" value="kaldir" />
            <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="Kaldırılıyor…">
              Yasağı kaldır
            </GonderDugmesi>
          </>
        )}
      </IslemFormu>
    );
  }
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-1">
        {(
          [
            ["tanimla", "Jeton / Plus"],
            ["uyar", "Uyar"],
            ["askiya", "Askıya al"],
            ["yasakla", "Yasakla"],
          ] as const
        ).map(([k, etiket]) => (
          <Dugme key={k} type="button" boyut="kucuk" tur={acik === k ? "ana" : k === "yasakla" ? "tehlike" : "cerceve"} onClick={() => setAcik(acik === k ? null : k)}>
            {etiket}
          </Dugme>
        ))}
      </div>
      {acik === "tanimla" && <SuTanimlaFormu id={id} ad={ad} kapat={() => setAcik(null)} />}
      {acik && acik !== "tanimla" && (
        <IslemFormu eylem={suKullaniciEylemi} onBasari={() => setAcik(null)} className="w-72 space-y-2 rounded-xl border bg-popover p-3 text-left shadow-lg">
          {() => (
            <>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="islem" value={acik} />
              <p className="text-xs text-muted-foreground">
                @{ad} ·{" "}
                {acik === "uyar" ? "Kullanıcıya bildirim olarak gider." : acik === "askiya" ? "Süre sonunda hesap kendiliğinden açılır." : "Hesap kalıcı kapanır, oturumları sonlanır."}
              </p>
              <MetinAlani name="metin" rows={2} required={acik === "uyar"} placeholder={acik === "uyar" ? "Uyarı metni" : "Sebep (kullanıcıya gösterilir)"} />
              {acik === "askiya" && <Girdi name="gun" inputMode="numeric" defaultValue="7" aria-label="Gün" placeholder="Gün" />}
              <GonderDugmesi boyut="kucuk" tur={acik === "yasakla" ? "tehlike" : "ana"} bekleme="Gönderiliyor…">
                Onayla
              </GonderDugmesi>
            </>
          )}
        </IslemFormu>
      )}
    </div>
  );
}

/** Şikayet sonuçlandırma */
export function SuSikayetIslemleri({
  id,
  hedefVar,
  eylemFn = suSikayetEylemi,
  silEtiketi = "İçeriği sil",
}: {
  id: string;
  hedefVar: boolean;
  eylemFn?: (o: IslemSonucu | null, fd: FormData) => Promise<IslemSonucu>;
  silEtiketi?: string;
}) {
  const [eylem, setEylem] = useState("dismiss");
  return (
    <IslemFormu eylem={eylemFn} className="flex flex-wrap items-end gap-2">
      {() => (
        <>
          <input type="hidden" name="id" value={id} />
          <Secim name="action" value={eylem} onChange={(e) => setEylem(e.target.value)} className="w-44" aria-label="Karar">
            <option value="dismiss">Yoksay</option>
            {hedefVar && <option value="warn">Kullanıcıyı uyar</option>}
            <option value="delete">{silEtiketi}</option>
            {hedefVar && <option value="suspend">Askıya al</option>}
            {hedefVar && <option value="ban">Kalıcı yasakla</option>}
          </Secim>
          {eylem === "suspend" && <Girdi name="days" inputMode="numeric" defaultValue="7" className="w-20" aria-label="Gün" />}
          {eylem !== "dismiss" && <Girdi name="note" placeholder="Not (kullanıcıya gösterilir)" className="w-56" />}
          <GonderDugmesi boyut="kucuk" tur={eylem === "ban" ? "tehlike" : "ana"} bekleme="İşleniyor…">
            Uygula
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function SuDuyuruFormu() {
  return (
    <IslemFormu eylem={suDuyuruEylemi} sifirla className="space-y-4">
      {({ hatalar }) => (
        <>
          <Alan etiket="Kime" hata={hatalar.audience?.[0]}>
            <Secim name="audience" defaultValue="all">
              <option value="all">Herkes (aktif hesaplar)</option>
              <option value="online">Şu an çevrimiçi olanlar</option>
              <option value="plus">SwipeUp+ üyeleri</option>
              <option value="free">Ücretsiz üyeler</option>
              <option value="verified">Doğrulanmış hesaplar</option>
              <option value="new7">Son 7 günde katılanlar</option>
              <option value="inactive">7 gündür girmeyenler</option>
            </Secim>
          </Alan>
          <Alan etiket="Başlık (isteğe bağlı)" hata={hatalar.title?.[0]}>
            <Girdi name="title" maxLength={60} placeholder="SwipeUp" />
          </Alan>
          <Alan etiket="Metin" hata={hatalar.text?.[0]}>
            <MetinAlani name="text" rows={4} maxLength={300} required placeholder="Kullanıcılara gidecek bildirim" />
          </Alan>
          <p className="text-xs text-muted-foreground">
            Kampanya veya indirim içeren metinler SwipeUp tarafından reddedilir (ticari ileti izni gerekir); bu tür bildirimleri SwipeUp panelinden gönderin.
            SwipeUp günde en fazla 10 toplu bildirime izin verir.
          </p>
          <GonderDugmesi bekleme="Gönderiliyor…">Gönder</GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function SuBakimFormu({ acik, mesaj }: { acik: boolean; mesaj?: string }) {
  return (
    <IslemFormu eylem={suBakimEylemi} className="space-y-3">
      {() => (
        <>
          <input type="hidden" name="on" value={acik ? "0" : "1"} />
          {!acik && <Girdi name="message" defaultValue={mesaj ?? ""} placeholder="Kullanıcılara gösterilecek mesaj (isteğe bağlı)" />}
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" name="notify" value="1" /> Kullanıcılara bildirim gönder
          </label>
          <GonderDugmesi tur={acik ? "ana" : "tehlike"} boyut="kucuk" bekleme="Uygulanıyor…">
            {acik ? "Bakım modunu kapat" : "Bakım modunu aç"}
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

function SuTanimlaFormu({ id, ad, kapat }: { id: string; ad: string; kapat: () => void }) {
  const [tur, setTur] = useState<"gift" | "pay">("gift");
  return (
    <IslemFormu eylem={suTanimlaEylemi} onBasari={kapat} className="w-80 space-y-2 rounded-xl border bg-popover p-3 text-left shadow-lg">
      {() => (
        <>
          <input type="hidden" name="id" value={id} />
          <p className="text-xs text-muted-foreground">@{ad} hesabına jeton ya da SwipeUp+ tanımla. Eksi jeton girerseniz düşülür.</p>
          <div className="grid grid-cols-2 gap-2">
            <Alan etiket="Jeton">
              <Girdi name="coins" inputMode="numeric" placeholder="0" />
            </Alan>
            <Alan etiket="SwipeUp+ (gün)">
              <Girdi name="plusDays" inputMode="numeric" placeholder="0" />
            </Alan>
          </div>
          <Secim name="kind" value={tur} onChange={(e) => setTur(e.target.value as "gift" | "pay")} aria-label="Tür">
            <option value="gift">Hediye (gelir yazılmaz)</option>
            <option value="pay">Ödeme karşılığı (gelire yazılır)</option>
          </Secim>
          {tur === "pay" && <Girdi name="amount" inputMode="decimal" placeholder="Alınan tutar (₺)" />}
          <Girdi name="note" placeholder="Not (kullanıcıya gösterilir)" />
          <GonderDugmesi boyut="kucuk" bekleme="Tanımlanıyor…">
            Tanımla
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

/**
 * İki seçenekli karar formu (onayla/reddet, ödendi/reddet, kabul/ret): not alanı ve iki düğme.
 * Hangi düğmeye basıldığı "karar" alanıyla gider.
 */
export function SuKararFormu({
  id,
  eylem,
  olumlu,
  olumsuz,
  olumluDeger,
  olumsuzDeger,
  notYeri = "Not (kullanıcıya gösterilir)",
}: {
  id: string;
  eylem: (o: IslemSonucu | null, fd: FormData) => Promise<IslemSonucu>;
  olumlu: string;
  olumsuz: string;
  olumluDeger: string;
  olumsuzDeger: string;
  notYeri?: string;
}) {
  // Basılan düğme, gönderimden hemen önce gizli alana yazılır (gönderen düğmenin adı/değeri her tarayıcıda form verisine girmez)
  const karar = useRef<HTMLInputElement>(null);
  return (
    <IslemFormu eylem={eylem} className="flex flex-wrap items-center gap-2">
      {() => (
        <>
          <input type="hidden" name="id" value={id} />
          <input ref={karar} type="hidden" name="karar" defaultValue="" />
          <Girdi name="note" placeholder={notYeri} className="min-w-48 flex-1" />
          <GonderDugmesi boyut="kucuk" bekleme="…" onClick={() => karar.current && (karar.current.value = olumluDeger)}>
            {olumlu}
          </GonderDugmesi>
          <GonderDugmesi boyut="kucuk" tur="cerceve" bekleme="…" onClick={() => karar.current && (karar.current.value = olumsuzDeger)}>
            {olumsuz}
          </GonderDugmesi>
        </>
      )}
    </IslemFormu>
  );
}

export function SuDestekCevap({ id, kapali }: { id: string; kapali: boolean }) {
  const islem = useRef<HTMLInputElement>(null);
  return (
    <IslemFormu eylem={suDestekEylemi} sifirla className="space-y-2">
      {() => (
        <>
          <input type="hidden" name="id" value={id} />
          <input ref={islem} type="hidden" name="islem" defaultValue="cevap" />
          <MetinAlani name="text" rows={4} maxLength={3000} placeholder="Cevabınız (kullanıcıya bildirim ve e-posta olarak gider)" />
          <div className="flex flex-wrap gap-2">
            <GonderDugmesi bekleme="Gönderiliyor…" onClick={() => islem.current && (islem.current.value = "cevap")}>
              Cevapla
            </GonderDugmesi>
            {!kapali && (
              <GonderDugmesi tur="cerceve" bekleme="…" onClick={() => islem.current && (islem.current.value = "kapat")}>
                Cevapla ve kapat / yalnız kapat
              </GonderDugmesi>
            )}
          </div>
        </>
      )}
    </IslemFormu>
  );
}
