import { Kupa, Tabak, Vazo } from "../(site)/gorseller";
import { Vitrin } from "../vitrin/[firma]/vitrin";

export const metadata = { title: "Örnek mağaza · Çini Atölyesi" };

export default function OrnekMagaza() {
  const urunler = [
    { id: "kupa", ad: "Lale desenli kupa", fiyat: 62000, aciklama: "Turkuaz sır ve lale motifi.", C: Kupa },
    { id: "tabak", ad: "Rumi tabak, 24 cm", fiyat: 89000, aciklama: "Sofra için çini desenli servis tabağı.", C: Tabak },
    { id: "vazo", ad: "Lacivert vazo", fiyat: 145000, aciklama: "Lacivert zemin üzerinde geometrik motifler.", C: Vazo },
  ];
  return <Vitrin
    slug="" kart={false}
    m={{ad:"Çini Atölyesi", aciklama:"Örnek mağaza · Ürünleri keşfedin ve sepeti deneyin.", renk:"#0e625f", yayinda:true}}
    urunler={urunler.map(({C,...urun})=>({...urun, stok:10, resim:null, tedarik:false}))}
    ornekGorseller={Object.fromEntries(urunler.map(({id,C})=>[id,<C key={id} className="h-32 w-32 sm:h-44 sm:w-44"/>]))}
  />;
}
