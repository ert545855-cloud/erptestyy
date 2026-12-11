import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { sistemIslemi } from "@/db";
import { env } from "@/lib/env";
import { KullaniciHatasi } from "@/lib/islem";

export const segmentler = {trendyol:"Trendyol satıcıları",pazaryeri:"Pazaryeri satıcıları",dropshipping:"Dropshipping yapanlar"};
export const segmentSemasi = z.enum(["trendyol","pazaryeri","dropshipping"]);
export type Segment = keyof typeof segmentler;
export const davetler = {
  trendyol: {konu:"Trendyol kataloğunuz kendi mağazanızda nasıl görünür?",metin:"Trendyol’da satış yapıyorsanız Dükian’da kataloğunuzu önizleyip ERP’ye aktarabilir, kendi mağazanızdaki siparişleri aynı panelden takip edebilirsiniz."},
  pazaryeri: {konu:"Bir ürününüzle kendi mağazanızı deneyin",metin:"Dükian, pazaryeri satışlarınızı ve kendi mağazanızı aynı panelde yönetmenizi sağlar. Ürünlerinizi listeleyebilir, stoklarınızı takip edebilir ve müşterinize WhatsApp üzerinden bir ürün linki gönderebilirsiniz."},
  dropshipping: {konu:"Tedarikçi kataloğunuzdan satışa giden yolu deneyin",metin:"Dükian’da tedarikçinizin CSV veya XML kataloğunu önizleyebilir, stok ve maliyeti kontrol edip seçtiğiniz ürünleri kendi mağazanızda satışa açabilirsiniz."}
};
export async function aliciEkle(fd:FormData, admin:string) {
  const segment=segmentSemasi.parse(fd.get("segment"));
  const kaynak=z.string().trim().min(3).max(200).parse(fd.get("kaynak"));
  const tarih=z.iso.date().parse(fd.get("tarih"));
  if(tarih>new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Istanbul"}))throw new KullaniciHatasi("İzin tarihi gelecekte olamaz.");
  const satirlar=String(fd.get("liste")||"").split(/[,;\s]+/).filter(Boolean);
  const adresler=z.array(z.email().max(254)).min(1).max(500).safeParse(satirlar.map(a=>a.toLowerCase()));
  if(!adresler.success)throw new KullaniciHatasi("Geçerli e-posta adresleri girin (en fazla 500).");
  if(fd.get("izin")!=="on")throw new KullaniciHatasi("Dükian e-postaları için izin kaynağını doğrulayın.");
  const rows=await sistemIslemi(tx=>tx.execute(sql`insert into erp.tanitim_alicilari(eposta,segment,izin_kaynagi,izin_tarihi,ekleyen)
    select distinct email,${segment},${kaynak},${tarih}::date,${admin}::text from jsonb_array_elements_text(${JSON.stringify(adresler.data)}::jsonb) as adres(email)
    on conflict (eposta) do nothing returning 1`));
  return `${rows.length} yeni alıcı eklendi. Mevcut adresler ve çıkış tercihleri korundu.`;
}
export async function tanitimOzet(){
  return sistemIslemi(tx=>tx.execute<{segment:Segment;hazir:number;bekleyen:number;gonderilen:number;hata:number;cikan:number}>(sql`
    select a.segment,count(*) filter(where a.cikis_at is null and q.id is null)::int hazir,
    count(*) filter(where q.durum in ('beklemede','gonderiliyor'))::int bekleyen,
    count(*) filter(where q.durum='gonderildi')::int gonderilen,count(*) filter(where q.durum='hata')::int hata,
    count(*) filter(where a.cikis_at is not null)::int cikan from erp.tanitim_alicilari a
    left join erp.eposta_kuyrugu q on lower(q.alici)=a.eposta and q.sablon='dukian_tanitim_v1' and q.firma_id is null group by a.segment`));
}
export async function davetHazirla(segment:Segment){
  const mesaj=davetler[segment];
  const dene=new URL("/dene",env().APP_URL).href;
  const kayit=new URL("/kayit?davet=",env().APP_URL).href;
  const cikis=new URL("/tanitim-tercihi/",env().APP_URL).href;
  const govde=`<p>Merhaba,</p><p>${mesaj.metin}</p><p>Ürün fotoğrafınızı yükleyerek mobil vitrininizi kayıt olmadan görebilirsiniz.</p><p><a href="${dene}">Kendi ürününüzle deneyin</a></p><p>Dükian ekibi</p>`;
  return sistemIslemi(async tx=>{
    const kayitlar=await tx.execute(sql`insert into erp.eposta_kuyrugu(alici,konu,sablon,html)
      select eposta,${mesaj.konu},'dukian_tanitim_v1',${govde}::text || '<p>Yeni mağazanız için bir ay ücretsiz deneme. Kart gerekmez.</p><p><a href="' || ${kayit}::text || davet_token || '">Bir aylık ücretsiz denememi başlat</a></p><p><a href="' || ${cikis}::text || cikis_token || '">Tanıtım e-postalarından ayrıl</a></p>'
      from erp.tanitim_alicilari where segment=${segment} and cikis_at is null on conflict do nothing returning 1`);
    return kayitlar.length;
  });
}
export async function tanitimDurdur(token:string){
  const id=z.uuid().parse(token);
  return sistemIslemi(async tx=>{
    const alicilar=await tx.execute<{eposta:string}>(sql`update erp.tanitim_alicilari set cikis_at=coalesce(cikis_at,now()) where cikis_token=${id} returning eposta`);
    if(!alicilar[0])return false;
    await tx.execute(sql`update erp.eposta_kuyrugu set durum='iptal' where firma_id is null and sablon='dukian_tanitim_v1' and alici=${alicilar[0].eposta} and durum='beklemede'`);
    return true;
  });
}

export async function saticiAdaylari() {
  return sistemIslemi(tx=>tx.execute<{marka:string;eposta:string;kaynak:string;magaza:string}>(sql`
    select marka,eposta,kaynak,magaza from erp.tanitim_adaylari order by marka`));
}
