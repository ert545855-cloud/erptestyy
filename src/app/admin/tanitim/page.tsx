import Link from "next/link";
import { adminAdresi } from "@/lib/adresler";
import { OnayliIslem } from "@/components/istemci";
import { davetler,segmentler,tanitimOzet,type Segment } from "@/modules/admin/tanitim";
import { superAdminGerekli } from "../yetki";
import { AliciFormu } from "./form";
import { gonder } from "./eylemler";
export const metadata={title:"Satıcı tanıtımı"};
export default async function Tanitim(){
 await superAdminGerekli();
 const durum=await tanitimOzet();
 return <div className="space-y-6"><h1 className="text-3xl font-bold">Satıcı tanıtımı</h1>
 <Link className="inline-block rounded-lg border px-4 py-2" href={adminAdresi("/tanitim/adaylar")}>Pazaryeri satıcı adaylarını incele</Link>
 <div className="grid gap-4 lg:grid-cols-3">{(Object.keys(segmentler) as Segment[]).map(key=>{
   const r=durum.find(v=>v.segment===key);
   return <article key={key} className="flex flex-col gap-4 rounded-xl border bg-card p-5"><h2 className="text-lg font-bold">{segmentler[key]}</h2>
   <div><strong className="text-3xl">{r?.hazir??0}</strong> davet edilebilir</div>
   <details className="rounded-lg border p-3"><summary>E-postayı önizle</summary><strong className="mt-3 block">{davetler[key].konu}</strong><p className="my-2">{davetler[key].metin}</p><p>Ürün fotoğrafınızı yükleyerek mobil vitrininizi kayıt olmadan görebilirsiniz.</p><a href="/dene" className="underline">Kendi ürününüzle deneyin</a><p>Yeni mağazanız için bir ay ücretsiz deneme. Kart gerekmez.</p></details>
   <p className="text-sm text-muted-foreground">Kuyrukta {r?.bekleyen??0} · SMTP’ye iletilen {r?.gonderilen??0} · Hatalı {r?.hata??0} · Ayrılan {r?.cikan??0}</p>
   {!!r?.hazir && <OnayliIslem eylem={gonder} gizliAlanlar={{segment:key}} onayMetni={segmentler[key]+" grubundaki uygun alıcılara tanıtım daveti gönderilsin mi?"}>Daveti gönder</OnayliIslem>}</article>;
 })}</div>
 <section className="max-w-2xl space-y-4 rounded-xl border bg-card p-5"><h2 className="text-xl font-semibold">İzinli satıcı listesi ekle</h2><AliciFormu/></section></div>;
}
