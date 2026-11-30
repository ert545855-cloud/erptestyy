import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { authDb } from "@/db";
import { dogrulamalar, hesaplar, kullanicilar, oturumlar } from "@/db/schema";
import { env } from "./env";
import { hemenGonder } from "@/modules/eposta/servis";

function olustur() {
  const e = env();
  const kok = e.ROOT_DOMAIN.split(":")[0]!;
  const yerel = kok === "localhost" || kok.endsWith(".localhost");
  const protokol = e.APP_URL.startsWith("https") ? "https" : "http";

  return betterAuth({
    appName: e.PRODUCT_NAME,
    baseURL: e.APP_URL,
    secret: e.BETTER_AUTH_SECRET,
    database: drizzleAdapter(authDb(), {
      provider: "pg",
      schema: { user: kullanicilar, session: oturumlar, account: hesaplar, verification: dogrulamalar },
    }),
    user: {
      additionalFields: {
        telefon: { type: "string", required: false },
        superAdmin: { type: "boolean", required: false, defaultValue: false, input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      resetPasswordTokenExpiresIn: 3600,
      sendResetPassword: async ({ user, url }) => {
        await hemenGonder({
          firmaId: null,
          alici: user.email,
          sablon: "sifre_sifirlama",
          veri: { ad: user.name, baglanti: url },
        });
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 gün
      updateAge: 60 * 60 * 24, // günde bir yenile
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
        "/request-password-reset": { window: 300, max: 3 },
      },
    },
    trustedOrigins: [
      e.APP_URL,
      `${protokol}://*.${e.ROOT_DOMAIN}`,
      `${protokol}://${e.ROOT_DOMAIN}`,
    ],
    advanced: {
      useSecureCookies: protokol === "https",
      cookiePrefix: "erp",
      // Oturum çerezi tüm firma alt alan adlarında geçerli (firma erişimi yine üyelikle kontrol edilir)
      crossSubDomainCookies:
        e.TENANT_MODE === "subdomain" && !yerel ? { enabled: true, domain: `.${kok}` } : undefined,
      defaultCookieAttributes: { sameSite: "lax", httpOnly: true },
      database: { generateId: () => crypto.randomUUID() },
    },
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof olustur>;
let ornek: Auth | null = null;

export function auth(): Auth {
  if (!ornek) ornek = olustur();
  return ornek;
}

export type Oturum = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;
