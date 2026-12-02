import type { Metadata } from "next";
import { env } from "@/lib/env";
import { Kart } from "@/components/ui";
import { KayitFormu } from "./kayit-formu";

export const metadata: Metadata = { title: "Kayıt ol" };
export const dynamic = "force-dynamic";

export default function KayitSayfasi() {
  const e = env();
  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-12 lg:grid-cols-2">
      <div className="hidden lg:block">
        <h1 className="text-3xl font-bold">Hesabınızı oluşturun</h1>
        <p className="mt-3 text-muted-foreground">
          Kayıt olduğunuz anda firmanız için ayrı bir adres, varsayılan depo, KDV oranları (%1, %10, %20), birimler ve kasa
          otomatik hazırlanır. Ardından paketinizi seçip ödemeyi yaparsınız; sonra işinize uygun özellikleri seçerek
          sistemi kendinize göre kurarsınız (mağaza, e-ticaret, AVM/tesis arıza takibi…).
        </p>
        <ul className="mt-6 space-y-2 text-sm text-muted-foreground">
          <li>• Verileriniz yalnızca sizin firmanıza aittir; başka firmalar göremez.</li>
          <li>• Dilediğiniz an tüm verinizi Excel olarak dışa aktarabilirsiniz.</li>
          <li>• Muhasebeciniz tek hesapla birden çok firmaya erişebilir.</li>
        </ul>
      </div>
      <Kart className="p-6">
        <KayitFormu kokAlan={e.ROOT_DOMAIN} yolModu={e.TENANT_MODE !== "subdomain"} />
      </Kart>
    </div>
  );
}
