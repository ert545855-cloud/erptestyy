import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import { genelAyarlar } from "@/lib/env";
import { PwaKaydi } from "@/components/pwa-kaydi";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: genelAyarlar.urunAdi, template: `%s · ${genelAyarlar.urunAdi}` },
  description: "KOBİ'ler için bulut tabanlı, açık kaynak ön muhasebe ve stok yönetimi (ERP)",
  applicationName: genelAyarlar.urunAdi,
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: genelAyarlar.urunAdi, statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

export default function KokYerlesim({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
        </ThemeProvider>
        <PwaKaydi />
      </body>
    </html>
  );
}
