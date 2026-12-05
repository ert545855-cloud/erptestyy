"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { onizlemeGoruldu } from "./eylemler";
import { Dugme, Girdi } from "@/components/ui";

export default function VitrinDenemesi() {
  const router = useRouter();
  const [ad,setAd] = useState("");
  const [magaza,setMagaza] = useState("");
  const [fiyat,setFiyat] = useState("");
  const [resim,setResim] = useState("");
  const [mesaj,setMesaj] = useState("");
  const iz = useRef("");
  const seq = useRef(0);
  useEffect(() => {
    try {
      iz.current=sessionStorage.getItem("dukian-deneme-id") || crypto.randomUUID();
      sessionStorage.setItem("dukian-deneme-id",iz.current);
      const d = JSON.parse(sessionStorage.getItem("dukian-vitrin") || "null");
      if (d) { setAd(d.ad); setMagaza(d.magaza); setFiyat(String(d.kurus/100)); setResim(d.resim); }
    } catch {}
  }, []);
  async function fotograf(file?: File) {
    const id = ++seq.current;
    setResim(""); setMesaj("");
    if (!file) return;
    try {
      if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 12*1024*1024) throw Error();
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 760 / Math.max(bitmap.width,bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1,Math.round(bitmap.width*scale));
      canvas.height = Math.max(1,Math.round(bitmap.height*scale));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff"; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height); bitmap.close();
      const image = canvas.toDataURL("image/jpeg",0.72);
      if (image.length>480000) throw Error();
      if (seq.current===id) {setResim(image); if(iz.current) void onizlemeGoruldu(iz.current).catch(()=>{});}
    } catch { if(seq.current===id)setMesaj("Fotoğraf açılamadı. 12 MB altında JPG, PNG veya WebP seç."); }
  }
  return <section className="mx-auto grid max-w-5xl items-center gap-10 px-5 py-12 md:grid-cols-2">
    <form className="space-y-5" onSubmit={e=>{
      e.preventDefault();
      if (!resim) return;
      try {
        sessionStorage.setItem("dukian-vitrin",JSON.stringify({iz:iz.current || undefined,ad:ad.trim(),magaza:magaza.trim(),kurus:Math.round(Number(fiyat)*100),resim}));
        router.push("/kayit?taslak=1&magaza="+encodeURIComponent(magaza.trim()));
      } catch {setMesaj("Taslağı saklamak için tarayıcı depolamasına izin ver.");}
    }}>
      <h1 className="baslik text-4xl font-bold">Kendi ürününle dene</h1>
      <p>Fotoğrafını seç, ürününün mobil vitrinde nasıl görüneceğini keşfet.</p>
      <label className="block">Ürün fotoğrafı<input type="file" accept="image/png,image/jpeg,image/webp" className="mt-2 block max-w-full rounded-lg border p-3" onChange={e=>fotograf(e.target.files?.[0])}/></label>
      <label className="block">Mağaza adı<Girdi required minLength={2} maxLength={60} value={magaza} onChange={e=>setMagaza(e.target.value)}/></label>
      <label className="block">Ürün adı<Girdi required maxLength={100} value={ad} onChange={e=>setAd(e.target.value)}/></label>
      <label className="block">Satış fiyatı (₺)<Girdi required type="number" min=".01" max="9999999" step=".01" value={fiyat} onChange={e=>setFiyat(e.target.value)}/></label>
      <Dugme type="submit" disabled={!resim}>Bu mağazayı kaydet</Dugme>
      <p role="status">{mesaj}</p>
    </form>
    <section aria-label="Mobil mağaza önizlemesi" className="mx-auto w-full max-w-sm overflow-hidden rounded-[2rem] border-8 border-slate-900 bg-white text-slate-950 shadow-xl">
      <header className="truncate bg-[#dffa20] px-6 py-5 text-xl font-black">{magaza || "Mağazan"}</header>
      {resim ? <img src={resim} alt={ad || "Seçtiğin ürün"} className="aspect-square w-full object-contain"/> : <div className="grid aspect-square place-items-center bg-stone-100 text-stone-600">Ürün fotoğrafın burada görünecek</div>}
      <div className="space-y-2 p-6"><h2 className="break-words text-2xl font-bold">{ad || "Ürünün"}</h2><p>{Number(fiyat || 0).toLocaleString("tr-TR",{style:"currency",currency:"TRY"})}</p></div>
    </section>
  </section>;
}
