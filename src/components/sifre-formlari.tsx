"use client";

import { useState, useTransition } from "react";
import { authClient } from "@/lib/auth-client";
import { Alan, Dugme, Girdi, Uyari } from "@/components/ui";

export function SifremiUnuttumFormu({ donusYolu }: { donusYolu: string }) {
  const [eposta, setEposta] = useState("");
  const [durum, setDurum] = useState<{ ok: boolean; metin: string } | null>(null);
  const [bekliyor, baslat] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        baslat(async () => {
          const r = await authClient.requestPasswordReset({ email: eposta, redirectTo: donusYolu });
          setDurum(
            r.error && r.error.status === 429
              ? { ok: false, metin: "Çok fazla istek. Lütfen birkaç dakika sonra tekrar deneyin." }
              : { ok: true, metin: "Bu e-posta kayıtlıysa şifre sıfırlama bağlantısı gönderildi. Gelen kutunuzu kontrol edin." },
          );
        });
      }}
    >
      {durum && <Uyari tur={durum.ok ? "basari" : "hata"}>{durum.metin}</Uyari>}
      <Alan etiket="E-posta" ad="eposta">
        <Girdi id="eposta" type="email" required value={eposta} onChange={(e) => setEposta(e.target.value)} />
      </Alan>
      <Dugme type="submit" className="w-full" disabled={bekliyor}>
        Sıfırlama bağlantısı gönder
      </Dugme>
    </form>
  );
}

export function SifreSifirlaFormu({ token, girisYolu }: { token: string | null; girisYolu: string }) {
  const [s1, setS1] = useState("");
  const [s2, setS2] = useState("");
  const [durum, setDurum] = useState<{ ok: boolean; metin: string } | null>(null);
  const [bekliyor, baslat] = useTransition();
  if (!token) return <Uyari tur="hata">Bağlantı geçersiz veya süresi dolmuş. Lütfen yeniden şifre sıfırlama isteyin.</Uyari>;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (s1.length < 8 || !/\d/.test(s1) || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(s1)) {
          setDurum({ ok: false, metin: "Şifre en az 8 karakter olmalı, harf ve rakam içermeli." });
          return;
        }
        if (s1 !== s2) {
          setDurum({ ok: false, metin: "Şifreler eşleşmiyor." });
          return;
        }
        baslat(async () => {
          const r = await authClient.resetPassword({ newPassword: s1, token });
          if (r.error) setDurum({ ok: false, metin: "Bağlantının süresi dolmuş olabilir. Yeniden isteyin." });
          else {
            setDurum({ ok: true, metin: "Şifreniz güncellendi. Giriş sayfasına yönlendiriliyorsunuz…" });
            setTimeout(() => (window.location.href = girisYolu), 1500);
          }
        });
      }}
    >
      {durum && <Uyari tur={durum.ok ? "basari" : "hata"}>{durum.metin}</Uyari>}
      <Alan etiket="Yeni şifre" ad="s1">
        <Girdi id="s1" type="password" autoComplete="new-password" value={s1} onChange={(e) => setS1(e.target.value)} />
      </Alan>
      <Alan etiket="Yeni şifre (tekrar)" ad="s2">
        <Girdi id="s2" type="password" autoComplete="new-password" value={s2} onChange={(e) => setS2(e.target.value)} />
      </Alan>
      <Dugme type="submit" className="w-full" disabled={bekliyor}>
        Şifreyi güncelle
      </Dugme>
    </form>
  );
}
