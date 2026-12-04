import { z } from "zod";

const semasi = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url("DATABASE_URL geçerli bir bağlantı adresi olmalı"),
  /** Ana alan adı: ornek.com (geliştirmede: localhost:3000) */
  ROOT_DOMAIN: z.string().min(1).default("yigitoperasyon.store"),
  APP_URL: z.string().url().default("https://yigitoperasyon.store"),
  /**
   * Kiracı çözümleme modu:
   *  - subdomain: firma.ornek.com (SaaS, varsayılan)
   *  - path:      ornek.com/f/firma (wildcard DNS olmadan)
   *  - single:    tek firmalık kurulum (firmanın kendi sunucusuna özel kurulum)
   */
  TENANT_MODE: z.enum(["subdomain", "path", "single"]).default("subdomain"),
  SINGLE_TENANT_SLUG: z.string().optional(),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET en az 32 karakter olmalı"),
  /** SMTP parolalarını şifrelemek için 32 baytlık anahtar (base64) */
  ENCRYPTION_KEY: z.string().min(40),
  SMTP_HOST: z.string().default("smtp.hostinger.com"),
  SMTP_PORT: z.coerce.number().default(465),
  SMTP_SECURE: z
    .string()
    .default("true")
    .transform((v) => v === "true"),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default("ERP <bildirim@localhost>"),
  IYZICO_API_KEY: z.string().optional(),
  IYZICO_SECRET_KEY: z.string().optional(),
  IYZICO_MERCHANT_ID: z.string().optional(),
  IYZICO_BASE_URL: z.string().url().default("https://sandbox-api.iyzipay.com"),
  /**
   * Abonelik/ödeme sistemi. Kendi sunucusuna tek firma kuranlar "false" yapar:
   * tüm modüller ve sınırsız limit açılır, deneme/ödeme ekranları gizlenir.
   */
  BILLING_ENABLED: z
    .string()
    .default("true")
    .transform((v) => v !== "false"),
  CRON_SECRET: z.string().min(16).optional(),
  SUPER_ADMIN_EMAILS: z.string().default(""),
  PRODUCT_NAME: z.string().default("Dükian"),
  /** SwipeUp yönetimi (süper admin → SwipeUp): uygulamanın adresi ve ERP köprü anahtarı. Anahtar yoksa bölüm kapalıdır. */
  SWIPEUP_URL: z.string().url().default("https://swipeup.live"),
  SWIPEUP_KOPRU_ANAHTARI: z.string().min(32).optional(),
  /** Yapay zekâ asistanı (Anthropic Claude API). Boşsa asistan kapalıdır. */
  ANTHROPIC_API_KEY: z.string().optional(),
  /** Google Drive yedeği için uygulamanın OAuth istemcisi (Google Cloud Console → Kimlik bilgileri) */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-sonnet-5-5"),
  ANTHROPIC_BASE_URL: z.string().url().default("https://api.anthropic.com"),
  /** Firma başına günlük asistan isteği sınırı */
  AI_GUNLUK_LIMIT: z.coerce.number().int().min(1).default(200),
});

export type Env = z.infer<typeof semasi>;

let onbellek: Env | null = null;

/** Ortam değişkenlerini ilk kullanımda doğrular (build sırasında hata vermez). */
export function env(): Env {
  if (onbellek) return onbellek;
  const sonuc = semasi.safeParse(process.env);
  if (!sonuc.success) {
    const hatalar = sonuc.error.issues.map((i) => `  • ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Ortam değişkenleri hatalı:\n${hatalar}`);
  }
  onbellek = sonuc.data;
  return onbellek;
}

/** İstemci tarafında da kullanılabilen herkese açık değerler */
export const genelAyarlar = {
  urunAdi: process.env.NEXT_PUBLIC_PRODUCT_NAME ?? "Dükian",
  kokAlan: process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "yigitoperasyon.store",
  kiraciModu: (process.env.NEXT_PUBLIC_TENANT_MODE ?? "subdomain") as "subdomain" | "path" | "single",
};
