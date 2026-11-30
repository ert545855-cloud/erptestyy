import type { EklentiTanimi } from "./tipler";
import { epostaEklentisi } from "./eposta";
import { bildirimEklentisi } from "./bildirimler";
import { kritikStokEklentisi } from "./kritik-stok";
import { tahsilatHatirlatmaEklentisi } from "./tahsilat-hatirlatma";
import { gunlukOzetEklentisi } from "./gunluk-ozet";
import { webhookEklentisi } from "./webhook";
import { siteIzlemeEklentisi } from "./site-izleme";
import { kanalEklentileri } from "./satis-kanali";
import { smsEklentisi, whatsappEklentisi } from "./mesajlasma";
import { efaturaEklentisi } from "./efatura";
import { asistanEklentisi } from "./asistan";
import { kargoEklentisi } from "./kargo";
import { parasutEklentisi } from "./parasut";
import { driveYedekEklentisi } from "./drive-yedek";

/** Kurulu tüm eklentiler. Yeni eklenti eklemek için buraya ekleyin. */
export const EKLENTILER: EklentiTanimi[] = [
  epostaEklentisi,
  bildirimEklentisi,
  kritikStokEklentisi,
  tahsilatHatirlatmaEklentisi,
  gunlukOzetEklentisi,
  webhookEklentisi,
  siteIzlemeEklentisi,
  ...kanalEklentileri,
  smsEklentisi,
  whatsappEklentisi,
  efaturaEklentisi,
  asistanEklentisi,
  kargoEklentisi,
  parasutEklentisi,
  driveYedekEklentisi,
];

export const eklentiHaritasi = new Map(EKLENTILER.map((e) => [e.kod, e]));
