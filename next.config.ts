import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker imajında standalone çıktı; Hostinger Node.js hosting gibi ortamlarda standart "next start"
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  poweredByHeader: false,
  serverExternalPackages: ["pdfmake", "exceljs", "bwip-js", "nodemailer", "postgres"],
  // Node 22'nin "module-sync" dışa aktarım koşuluyla yüklenen dosyalar izleyicide atlanıyor (exceljs → unzipper →
  // … → generator-function/require.mjs). Standalone çıktıda eksik kalınca ürün ve dışa aktarım sayfaları 500 veriyordu.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/generator-function/**", "./node_modules/async-function/**", "./node_modules/set-cookie-parser/**"],
  },
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
