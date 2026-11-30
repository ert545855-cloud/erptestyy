import Link from "next/link";
import { env } from "@/lib/env";
import { TemaDugmesi } from "@/components/istemci";
import { superAdminGerekli } from "./yetki";

export const metadata = { title: { default: "Süper Admin", template: "%s · Süper Admin" }, robots: { index: false } };

export default async function AdminYerlesimi({ children }: { children: React.ReactNode }) {
  const a = await superAdminGerekli();
  const t = env().TENANT_MODE === "subdomain" ? "" : "/admin";
  return (
    <div className="min-h-dvh">
      <header className="border-b bg-sidebar">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 text-sm">
          <span className="font-semibold">SwipeVerse · Süper Admin</span>
          <Link href={`${t}/`} className="text-muted-foreground hover:text-foreground">Özet</Link>
          <Link href={`${t}/firmalar`} className="text-muted-foreground hover:text-foreground">Firmalar</Link>
          <Link href={`${t}/paketler`} className="text-muted-foreground hover:text-foreground">Paketler</Link>
          <Link href={`${t}/swipeup`} className="text-muted-foreground hover:text-foreground">SwipeUp</Link>
          <span className="ml-auto text-muted-foreground">{a.eposta}</span>
          <TemaDugmesi />
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main>
    </div>
  );
}
