import type { MetadataRoute } from "next";
import { genelAyarlar } from "@/lib/env";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: genelAyarlar.urunAdi,
    short_name: "Dükian",
    description: "KOBİ'ler için stok, cari, satış ve kasa yönetimi",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#ffffff",
    theme_color: "#2563eb",
    lang: "tr",
    categories: ["business", "finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Hızlı Satış", url: "/pos" },
      { name: "Ürünler", url: "/urunler" },
    ],
  };
}
