import type { Metadata } from "next";
import Link from "next/link";
import { HesapEkrani } from "@/components/tanitim/hesap-ekrani";
import { GirisFormu } from "@/components/giris-formu";
import { firmalarim } from "./eylemler";

export const metadata: Metadata = { title: "Giriş" };

export default async function GirisSayfasi({ searchParams }: { searchParams: Promise<{ donus?: string }> }) {
  const { donus } = await searchParams;
  const hedef = donus && /^\/(?!\/)/.test(donus) && !donus.includes("\\") ? donus : undefined;
  return (
    <HesapEkrani baslik="Tekrar hoş geldiniz." aciklama="Mağazanıza ve ERP panelinize erişmek için giriş yapın."
      alt={<>Hesabınız yok mu? <Link href="/kayit">Hesap oluşturun</Link></>}>
      <GirisFormu firmalariGetir={firmalarim} hedef={hedef} />
    </HesapEkrani>
  );
}
