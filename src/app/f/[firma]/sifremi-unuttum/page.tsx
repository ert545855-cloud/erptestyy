import { Kart } from "@/components/ui";
import { SifremiUnuttumFormu } from "@/components/sifre-formlari";
import { tabanYol } from "@/modules/kiraci/baglam";

export default async function Sayfa({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="mb-6 text-center text-2xl font-semibold">Şifre sıfırlama</h1>
      <Kart className="p-6">
        <SifremiUnuttumFormu donusYolu={`${tabanYol(firma)}/sifre-sifirla`} />
      </Kart>
    </div>
  );
}
