import { swipeupAcikMi } from "@/modules/swipeup/istemci";
import { Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik } from "@/components/ui";
import { SuDuyuruFormu } from "../islemler";

export const metadata = { title: "SwipeUp bildirimi" };

export default function SwipeUpDuyuru() {
  if (!swipeupAcikMi()) return null;
  return (
    <Kart className="max-w-2xl">
      <KartBaslik>
        <KartAdi>Bildirim gönder</KartAdi>
        <KartAciklama>Seçilen kullanıcılara uygulama içi bildirim ve anlık bildirim olarak gider.</KartAciklama>
      </KartBaslik>
      <KartIcerik>
        <SuDuyuruFormu />
      </KartIcerik>
    </Kart>
  );
}
