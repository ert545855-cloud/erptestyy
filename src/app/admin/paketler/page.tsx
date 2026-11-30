import { paketListesi } from "@/modules/admin/servis";
import { Kart } from "@/components/ui";
import { tutarYazi } from "@/lib/para";
import { PaketFormu } from "./form";

export const dynamic = "force-dynamic";

export default async function Paketler() {
  const l = await paketListesi();
  return (
    <>
      <h1 className="mb-2 text-2xl font-semibold">Paketler</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Fiyatlar kod değişmeden buradan güncellenir. iyzico plan referanslarını iyzico panelinde (Abonelik → Ürünler → Planlar) oluşturup girin.
      </p>
      <div className="grid gap-4 lg:grid-cols-3">
        {l.map((p) => (
          <Kart key={p.id} className="p-5">
            <PaketFormu
              p={{
                id: p.id,
                kod: p.kod,
                ad: p.ad,
                aylik: tutarYazi(p.aylikFiyatKurus),
                yillik: tutarYazi(p.yillikFiyatKurus),
                kullaniciLimiti: p.kullaniciLimiti?.toString() ?? "",
                urunLimiti: p.urunLimiti?.toString() ?? "",
                iyzicoAylik: p.iyzicoAylikPlanRef ?? "",
                iyzicoYillik: p.iyzicoYillikPlanRef ?? "",
                aktif: p.aktif,
                moduller: p.moduller.join(", "),
              }}
            />
          </Kart>
        ))}
      </div>
    </>
  );
}
