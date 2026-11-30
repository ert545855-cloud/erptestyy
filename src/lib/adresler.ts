import "server-only";
import { env } from "./env";

/** Firmanın tam panel adresi */
export function firmaAdresi(slug: string, yol = "/"): string {
  const e = env();
  const protokol = e.APP_URL.startsWith("https") ? "https" : "http";
  const y = yol.startsWith("/") ? yol : `/${yol}`;
  if (e.TENANT_MODE === "subdomain") return `${protokol}://${slug}.${e.ROOT_DOMAIN}${y === "/" ? "" : y}`;
  if (e.TENANT_MODE === "path") return `${e.APP_URL}/f/${slug}${y === "/" ? "" : y}`;
  return `${e.APP_URL}${y === "/" ? "" : y}`;
}

export function adminAdresi(yol = "/"): string {
  const e = env();
  const protokol = e.APP_URL.startsWith("https") ? "https" : "http";
  if (e.TENANT_MODE === "subdomain") return `${protokol}://admin.${e.ROOT_DOMAIN}${yol === "/" ? "" : yol}`;
  return `${e.APP_URL}/admin${yol === "/" ? "" : yol}`;
}
