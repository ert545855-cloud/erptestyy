import Image from "next/image";
import { Vitrin } from "../vitrin/[firma]/vitrin";
import { ornekUrunler } from "./urunler";

export const metadata = { title: "Örnek mağaza · Tempo Spor" };

export default function OrnekMagaza() {
  const gorseller = Object.fromEntries(ornekUrunler.map(({ id, resim }) => [
    id, <Image unoptimized key={id} src={resim} width={640} height={520} alt="" className="h-full w-full object-cover object-center motion-safe:transition-transform motion-safe:duration-500 motion-safe:hover:scale-105" />,
  ]));
  return (
    <Vitrin
      slug=""
      kart={false}
      m={{ ad: "Tempo Spor", aciklama: "Koşu ve antrenman koleksiyonunu keşfet, örnek mağazada sepeti dene.", renk: "#203288", yayinda: true }}
      urunler={ornekUrunler.map((urun) => ({ ...urun, stok: 10, tedarik: false }))}
      ornekGorseller={gorseller}
    />
  );
}
