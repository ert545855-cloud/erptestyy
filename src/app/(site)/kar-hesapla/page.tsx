"use client";
import { useState } from "react";
import Link from "next/link";
import { Girdi } from "@/components/ui";
import { tl } from "@/lib/para";

export default function KarHesapla() {
  const [alan,setAlan] = useState(["","","","",""]);
  const [satis,maliyet,indirim,kargo,oran] = alan.map(Number);
  const net = Math.round(satis!*100)-Math.round(indirim!*100);
  const komisyon = Math.round(net*oran!/100);
  const kar = net-komisyon-Math.round(maliyet!*100)-Math.round(kargo!*100);
  const uygun = alan[0]!=="" && alan[1]!=="" && net>=0 && alan.every(v=>Number.isFinite(Number(v)) && Number(v)>=0) && oran!<=100;
  return <section className="mx-auto max-w-xl space-y-5 px-5 py-12"><h1 className="baslik text-4xl font-bold">Bu satıştan bana ne kalır?</h1>
    <p>Tutarları KDV hariç gir. Komisyon indirimli satış tutarı üzerinden hesaplanır.</p>
    {["Satış fiyatı (₺)","Ürün maliyeti (₺)","İndirim (₺)","Kargo gideri (₺)","Komisyon (%)"].map((label,i)=><label className="block" key={label}>{label}<Girdi type="number" min="0" max={i===4?100:undefined} step=".01" placeholder={i>1?"0":undefined} value={alan[i]} onChange={e=>setAlan(alan.map((v,j)=>i===j?e.target.value:v))}/></label>)}
    <div aria-live="polite" className="rounded-xl bg-[#dffa20] p-5 text-slate-950">{uygun?<><small>Komisyon {tl(komisyon)}</small><p className="text-2xl font-bold">Tahmini kâr {tl(kar)}</p></>:"Satış fiyatını ve maliyeti gir. İndirim satış fiyatını, komisyon %100’ü aşamaz."}</div>
    <Link href="/kayit" className="font-bold underline">Kendi ürünlerimle takip et →</Link></section>;
}
