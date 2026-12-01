/** Satış kanalı eklenti kodları (istemci ve menü için; adaptörleri yüklemez) */
export const KANAL_KODLARI = ["trendyol", "hepsiburada", "n11", "woocommerce", "shopify", "ticimax", "ideasoft", "ciceksepeti", "pazarama", "amazon", "swipeup"] as const;
export type KanalKodu = (typeof KANAL_KODLARI)[number];
