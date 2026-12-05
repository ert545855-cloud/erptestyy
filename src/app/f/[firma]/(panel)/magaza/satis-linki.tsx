"use client";
import { linkPaylasildi } from "./paylasim";
import { useState } from "react";
export function SatisLinki({url,ad}:{url:string;ad:string}) {
  const [mesaj,setMesaj] = useState("");
  return <div className="mb-2 flex flex-wrap items-center gap-4 text-sm">
    <button className="underline" type="button" onClick={async()=>{
      try { await navigator.clipboard.writeText(url); setMesaj("Link kopyalandı."); void linkPaylasildi().catch(()=>{}); }
      catch { setMesaj(url); }
    }}>Satış linkini kopyala</button>
    <a onClick={()=>void linkPaylasildi().catch(()=>{})} target="_blank" rel="noreferrer" className="underline" href={"https://wa.me/?text="+encodeURIComponent(ad+" "+url)}>WhatsApp’ta paylaş</a>
    <span role="status" className="break-all">{mesaj}</span>
  </div>;
}
