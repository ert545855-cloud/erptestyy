import { superAdminGerekli } from "../../yetki";
import { saticiAdaylari } from "@/modules/admin/tanitim";
export const metadata={title:"Pazaryeri satıcı adayları"};
export default async function Adaylar(){
  await superAdminGerekli();
  const rows=await saticiAdaylari();
  return <section className="space-y-4"><h1 className="text-2xl font-bold">Pazaryeri satıcı adayları</h1>
    <p>{rows.length} kurumsal iletişim adresi. Gönderim uygunluğu kontrol bekliyor.</p>
    <ul className="divide-y rounded-xl border bg-card px-4">{rows.map(r=><li key={r.eposta} className="flex flex-wrap items-center justify-between gap-4 py-3">
      <div><strong>{r.marka}</strong><p>{r.eposta}</p></div><div className="flex gap-4 text-sm underline">
        <a href={r.kaynak} target="_blank" rel="noreferrer">Adres kaynağı</a><a href={r.magaza} target="_blank" rel="noreferrer">Mağaza</a>
      </div></li>)}</ul></section>;
}
