import "server-only";
import type { Servis } from "./tanim";
import { netgsmServisi } from "./servisler/netgsm";
import { whatsappServisi } from "./servisler/whatsapp";
import { nilveraServisi } from "./servisler/nilvera";
import { iyzicoServisi } from "./servisler/iyzico";

/** Bağlanabilen dış servisler (tür → tanım) */
export const SERVISLER: Servis[] = [netgsmServisi, whatsappServisi, nilveraServisi, iyzicoServisi];
export const servisHaritasi = new Map(SERVISLER.map((s) => [s.tur, s]));
