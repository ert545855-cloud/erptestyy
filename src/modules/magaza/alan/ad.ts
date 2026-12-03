import { domainToASCII } from "node:url";
import { isIP } from "node:net";

export function alanAdi(girdi: string, kok: string): string {
  const aday = girdi.trim().toLowerCase().replace(/\.$/, "");
  const ascii = domainToASCII(aday);
  const etiketler = ascii.split(".");
  const platform = kok.toLowerCase().split(":")[0];
  if (
    /[\s/:@?#%\\]/.test(aday) ||
    !ascii ||
    ascii.length > 253 ||
    isIP(ascii) ||
    etiketler.length < 2 ||
    !/^[a-z][a-z0-9-]+$/.test(etiketler.at(-1)!) ||
    etiketler.some((e) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(e)) ||
    ascii === platform ||
    ascii.endsWith(`.${platform}`)
  ) {
    throw new Error("Geçerli bir özel alan adı girin. Örnek: butik.com");
  }
  return ascii;
}
