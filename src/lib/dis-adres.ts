import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { KullaniciHatasi } from "@/lib/islem";

/**
 * Firmanın girdiği dış adresleri (izlenen site, e-ticaret mağazası) doğrular. Sunucunun kendi ağına
 * (localhost, 10.x, 192.168.x, bulut meta veri servisi 169.254.169.254, IPv6 yerel adresler) istek
 * atılmasını (SSRF) engellemek için adın çözümlendiği TÜM IP'ler kontrol edilir.
 */
export function ozelAgMi(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    if (x === "::" || x === "::1") return true;
    if (x.startsWith("::ffff:")) return ozelAgMi(x.slice(7));
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(x);
  }
  return true;
}

export async function disAdresDogrula(adres: string, { yalnizHttps = false } = {}): Promise<URL> {
  let u: URL;
  try {
    u = new URL(adres.trim());
  } catch {
    throw new KullaniciHatasi("Geçerli bir adres girin (ör. https://ornek.com).");
  }
  if (!["https:", ...(yalnizHttps ? [] : ["http:"])].includes(u.protocol)) {
    throw new KullaniciHatasi(yalnizHttps ? "Adres https:// ile başlamalı." : "Adres http:// veya https:// ile başlamalı.");
  }
  if (u.username || u.password) throw new KullaniciHatasi("Adreste kullanıcı adı/şifre olmamalı.");
  if (u.port && !["80", "443", "8080", "8443"].includes(u.port)) throw new KullaniciHatasi("Yalnızca 80, 443, 8080 ve 8443 portlarına izin verilir.");
  const ad = u.hostname.replace(/^\[|\]$/g, "");
  if (ad === "localhost" || ad.endsWith(".local") || ad.endsWith(".internal")) throw new KullaniciHatasi("Yerel ağ adreslerine izin verilmez.");
  let ipler: string[];
  try {
    ipler = isIP(ad) ? [ad] : (await lookup(ad, { all: true })).map((x) => x.address);
  } catch {
    throw new KullaniciHatasi(`${ad} adı çözümlenemedi (alan adı yanlış ya da DNS kaydı yok).`);
  }
  if (ipler.length === 0 || ipler.some(ozelAgMi)) throw new KullaniciHatasi("Yerel ağ adreslerine izin verilmez.");
  return u;
}
