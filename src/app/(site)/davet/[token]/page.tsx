import Link from "next/link";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { davetBul } from "@/modules/kayit/davet";
import { Kart, Uyari } from "@/components/ui";
import { DavetKabulFormu } from "./form";

export const metadata = { title: "Davet" };

export default async function Davet({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = await davetBul(token);
  const oturum = await auth().api.getSession({ headers: await headers() });
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Kart className="p-6">
        {!d ? (
          <Uyari tur="hata">Davet bağlantısı geçersiz veya süresi dolmuş. Firma yöneticinizden yeni davet isteyin.</Uyari>
        ) : (
          <>
            <h1 className="text-xl font-semibold">{d.firma}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              <b>{d.eposta}</b> adresi <b>{d.rol}</b> rolüyle davet edildi.
            </p>
            <div className="mt-6">
              {oturum ? (
                <DavetKabulFormu token={token} mod="oturum" eposta={oturum.user.email} />
              ) : d.hesapVar ? (
                <Uyari>
                  Bu e-posta ile hesabınız var. <Link href={`/giris?donus=${encodeURIComponent(`/davet/${token}`)}`} className="text-primary underline">Giriş yapın</Link>, ardından daveti kabul edin.
                </Uyari>
              ) : (
                <DavetKabulFormu token={token} mod="yeni" eposta={d.eposta} />
              )}
            </div>
          </>
        )}
      </Kart>
    </div>
  );
}
