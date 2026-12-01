import "server-only";
import type { Kanal } from "../kanal";
import { wooCommerceKanali } from "./woocommerce";
import { trendyolKanali } from "./trendyol";
import { hepsiburadaKanali } from "./hepsiburada";
import { n11Kanali } from "./n11";
import { shopifyKanali } from "./shopify";
import { swipeupKanali } from "./swipeup";
import { ticimaxKanali } from "./ticimax";
import { ideasoftKanali } from "./ideasoft";
import { ciceksepetiKanali } from "./ciceksepeti";
import { pazaramaKanali } from "./pazarama";
import { amazonKanali } from "./amazon";

/** Kurulu satış kanalları. Eklenti kodu = platform. */
export const KANALLAR: Kanal[] = [trendyolKanali, hepsiburadaKanali, n11Kanali, amazonKanali, ciceksepetiKanali, pazaramaKanali, wooCommerceKanali, shopifyKanali, ticimaxKanali, ideasoftKanali, swipeupKanali];
export const kanalHaritasi = new Map(KANALLAR.map((k) => [k.platform, k]));
export const KANAL_KODLARI = KANALLAR.map((k) => k.platform);
