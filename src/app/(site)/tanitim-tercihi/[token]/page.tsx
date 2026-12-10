import { notFound,redirect } from "next/navigation";
import { z } from "zod";
import { tanitimDurdur } from "@/modules/admin/tanitim";
export const metadata={title:"E-posta tercihi",robots:{index:false,follow:false},referrer:"no-referrer" as const};
export default async function Tercih({params,searchParams}:{params:Promise<{token:string}>;searchParams:Promise<{sonuc?:string}>}){
 const {token}=await params;
 if(!z.uuid().safeParse(token).success)notFound();
 const {sonuc}=await searchParams;
 async function ayril(){
   "use server";
   if(!await tanitimDurdur(token))notFound();
   redirect("/tanitim-tercihi/"+token+"?sonuc=tamam");
 }
 return <section className="mx-auto max-w-lg space-y-5 px-4 py-16"><h1 className="text-3xl font-bold">Dükian tanıtım e-postaları</h1>{sonuc==="tamam"?<p>Tanıtım aboneliğiniz kapatıldı.</p>:<form action={ayril}><button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">Tanıtım e-postalarından ayrıl</button></form>}</section>;
}
