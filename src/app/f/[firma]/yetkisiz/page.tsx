import Link from "next/link";
import { tabanYol } from "@/modules/kiraci/baglam";

export default async function Yetkisiz({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  return (
    <div className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <h1 className="text-2xl font-semibold">Erişim yetkiniz yok</h1>
        <p className="mt-2 text-muted-foreground">
          Bu firmaya üye değilsiniz ya da bu sayfayı görüntüleme izniniz yok. Firma yöneticinizle iletişime geçin.
        </p>
        <div className="mt-6 flex justify-center gap-4 text-sm">
          <Link href={`${tabanYol(firma)}/`} className="text-primary">Ana sayfa</Link>
          <Link href={`${tabanYol(firma)}/giris`} className="text-primary">Farklı hesapla giriş</Link>
        </div>
      </div>
    </div>
  );
}
