"use client";
import { IslemFormu,GonderDugmesi } from "@/components/istemci";
import { ekle } from "./eylemler";
export function AliciFormu(){
 const input="block w-full rounded-lg border bg-background p-2";
 return <IslemFormu eylem={ekle} sifirla className="grid gap-3">{()=> <>
   <label>Satıcı grubu<select name="segment" className={input}><option value="trendyol">Trendyol satıcıları</option><option value="dropshipping">Dropshipping yapanlar</option><option value="pazaryeri">Pazaryeri satıcıları</option></select></label>
   <label>E-posta adresleri<textarea required name="liste" maxLength={128000} rows={4} className={input} placeholder="Her satıra bir adres, en fazla 500 adres"/></label>
   <div className="grid gap-3 sm:grid-cols-2"><label>İzin kaynağı<input required name="kaynak" minLength={3} maxLength={200} className={input} placeholder="Örn. satıcı buluşması formu"/></label>
   <label>İzin tarihi<input required name="tarih" type="date" className={input}/></label></div>
   <label className="flex items-start gap-2"><input required type="checkbox" name="izin" className="mt-1"/>Bu adreslerin belirtilen tarihte Dükian tanıtım e-postalarına izin verdiğini doğruladım.</label>
   <GonderDugmesi>Listeye ekle</GonderDugmesi>
 </>}</IslemFormu>;
}
