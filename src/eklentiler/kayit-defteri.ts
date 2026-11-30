import type { EklentiTanimi } from "./tipler";
import { epostaEklentisi } from "./eposta";
import { bildirimEklentisi } from "./bildirimler";
import { kritikStokEklentisi } from "./kritik-stok";
import { tahsilatHatirlatmaEklentisi } from "./tahsilat-hatirlatma";
import { gunlukOzetEklentisi } from "./gunluk-ozet";
import { webhookEklentisi } from "./webhook";

/** Kurulu tüm eklentiler. Yeni eklenti eklemek için buraya ekleyin. */
export const EKLENTILER: EklentiTanimi[] = [
  epostaEklentisi,
  bildirimEklentisi,
  kritikStokEklentisi,
  tahsilatHatirlatmaEklentisi,
  gunlukOzetEklentisi,
  webhookEklentisi,
];

export const eklentiHaritasi = new Map(EKLENTILER.map((e) => [e.kod, e]));
