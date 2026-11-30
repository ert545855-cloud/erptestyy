import { Kart } from "@/components/ui";
import { SifremiUnuttumFormu } from "@/components/sifre-formlari";

export const metadata = { title: "Şifremi unuttum" };

export default function Sayfa() {
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="mb-6 text-center text-2xl font-semibold">Şifre sıfırlama</h1>
      <Kart className="p-6">
        <SifremiUnuttumFormu donusYolu="/sifre-sifirla" />
      </Kart>
    </div>
  );
}
