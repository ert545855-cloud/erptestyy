"use server";
import { revalidatePath } from "next/cache";
import { superAdminGerekli } from "../yetki";
import { aliciEkle,davetHazirla,segmentSemasi } from "@/modules/admin/tanitim";
import { islem, type IslemSonucu } from "@/lib/islem";
import { kuyruguArkadaIsle } from "@/modules/eposta/servis";
export async function ekle(_:IslemSonucu|null,fd:FormData){
 const a=await superAdminGerekli();
 const r=await islem(()=>aliciEkle(fd,a.id)); revalidatePath("/admin/tanitim");return {...r,mesaj:r.veri??r.mesaj};
}
export async function gonder(_:IslemSonucu|null,fd:FormData){
 await superAdminGerekli();
 const r=await islem(async()=>{
   const n=await davetHazirla(segmentSemasi.parse(fd.get("segment")));
   if(n)kuyruguArkadaIsle();
   return `${n} davet gönderim kuyruğuna eklendi.`;
 });
 revalidatePath("/admin/tanitim");return {...r,mesaj:r.veri??r.mesaj};
}
