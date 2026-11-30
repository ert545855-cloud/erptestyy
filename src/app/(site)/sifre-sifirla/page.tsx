import { Kart } from "@/components/ui";
import { SifreSifirlaFormu } from "@/components/sifre-formlari";

export const metadata = { title: "Yeni şifre" };

export default async function Sayfa({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="mb-6 text-center text-2xl font-semibold">Yeni şifre belirleyin</h1>
      <Kart className="p-6">
        <SifreSifirlaFormu token={token ?? null} girisYolu="/giris" />
      </Kart>
    </div>
  );
}
