import {PanelGeri} from "@/components/panel-geri";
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
      <header className="sticky top-0 z-30 border-b bg-sidebar/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2 text-sm">
          <PanelGeri taban={t}/><span className="shrink-0 font-semibold">
            Süper Admin
            <span className="hidden font-normal text-muted-foreground sm:inline"> · Dükian</span>
          </span>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden truncate text-muted-foreground md:inline">{a.eposta}</span>
            <TemaDugmesi />
          </div>
        </div>
        {/* Telefonda yana kayan sekme çubuğu */}
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 pb-2 text-sm [scrollbar-width:none]">
          {[
            ["/", "Özet"],
            ["/firmalar", "Firmalar"],
            ["/paketler", "Paketler"],
            ["/swipeup", "SwipeUp"],
            ["/tanitim", "Satıcı tanıtımı"],
            ["/platform", "Platform"],
          ].map(([yol, ad]) => (
            <Link key={yol} href={`${t}${yol}`} className="shrink-0 rounded-full border px-3 py-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground">
              {ad}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-7xl p-4 sm:p-6">{children}</main>
    </div>
  );
}
