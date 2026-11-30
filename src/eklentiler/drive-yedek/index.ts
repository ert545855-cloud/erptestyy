import { gerekirseYedekAl } from "@/modules/yedek/servis";
import type { EklentiTanimi } from "../tipler";

/** Google Drive yedeği: her gece (01-06 arası) tüm verinin Excel yedeği firmanın kendi Drive'ına */
export const driveYedekEklentisi: EklentiTanimi = {
  kod: "drive_yedek",
  ad: "Google Drive Yedeği",
  aciklama: "Her gece tüm verilerinizin Excel yedeğini kendi Google Drive hesabınıza koyar; son 30 yedek saklanır.",
  kategori: "diger",
  surum: "1.0.0",
  yazar: "SwipeVerse",
  menu: [{ etiket: "Drive yedeği", yol: "/eklentiler/yedek" }],
  periyodik: async (b) => {
    await gerekirseYedekAl(b.vt, b.firmaId);
  },
};
