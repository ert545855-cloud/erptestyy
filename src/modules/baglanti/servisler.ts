import "server-only";
import type { Servis } from "./tanim";
import { netgsmServisi } from "./servisler/netgsm";
import { whatsappServisi } from "./servisler/whatsapp";
import { nilveraServisi } from "./servisler/nilvera";
import { iyzicoServisi } from "./servisler/iyzico";
import { geliverServisi } from "./servisler/geliver";
import { parasutServisi } from "./servisler/parasut";

/** Bağlanabilen dış servisler (tür → tanım) */
export const SERVISLER: Servis[] = [netgsmServisi, whatsappServisi, nilveraServisi, iyzicoServisi, geliverServisi, parasutServisi];
export const servisHaritasi = new Map(SERVISLER.map((s) => [s.tur, s]));
