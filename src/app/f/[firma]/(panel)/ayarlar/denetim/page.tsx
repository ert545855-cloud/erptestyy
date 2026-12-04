import {tl} from "@/lib/para";
import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { denetimListesi } from "@/modules/ayarlar/servis";
import { Dugme, Rozet, SayfaBasligi, Secim, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { tarihSaatYazi } from "@/lib/tarih";

export const metadata = { title: "Denetim kaydı" };

const TABLOLAR = ["urunler", "cariler", "belgeler", "tahsilat_odemeler", "kasa_hesaplari", "uyelikler", "roller", "rol_izinleri", "firma_ayarlari", "firmalar", "depolar", "firma_eklentileri"];
const EYLEM = { ekle: "Ekleme", guncelle: "Güncelleme", sil: "Silme", kalici_sil: "Kalıcı silme" } as Record<string, string>;

function ozet(o: unknown): string {
  if (!o || typeof o !== "object") return "";
  return Object.entries(o as Record<string, unknown>)
    .filter(([k]) => !["id", "firma_id", "created_at", "updated_at"].includes(k))
    .slice(0, 6)
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" · ")
    .slice(0, 240);
}

export default async function Denetim({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ tablo?: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ayarlar");
  const { tablo } = await searchParams;
  const l = await kiraciOku(k, (tx) => denetimListesi(tx, { tablo: TABLOLAR.includes(tablo ?? "") ? tablo : undefined, limit: 300 }));
  return (
    <>
      <SayfaBasligi baslik="Denetim kaydı" aciklama="Kritik tablolardaki tüm değişiklikler veritabanı tetikleyicileriyle otomatik ve değiştirilemez şekilde kaydedilir." />
      <form className="mb-4 flex gap-2">
        <Secim name="tablo" defaultValue={tablo ?? ""} className="max-w-60">
          <option value="">Tüm tablolar</option>
          {TABLOLAR.map((t) => <option key={t} value={t}>{t}</option>)}
        </Secim>
        <Dugme type="submit" tur="ikincil">Filtrele</Dugme>
      </form>
      <Tablo>
        <TBaslik>
          <TSatir>
            <TB>Zaman</TB>
            <TB>Kullanıcı</TB>
            <TB>İşlem</TB>
            <TB>Tablo</TB>
            <TB>Değişiklik</TB>
          </TSatir>
        </TBaslik>
        <TGovde>
          {l.map((d) => (
            <TSatir key={d.id}>
              <TH className="whitespace-nowrap">{tarihSaatYazi(d.zaman)}</TH>
              <TH>
                {d.kullanici ?? "Sistem"}
                {d.admin && <Rozet tur="uyari" className="ml-1">Destek</Rozet>}
                {d.ip && <span className="block text-xs text-muted-foreground">{d.ip}</span>}
              </TH>
              <TH>{EYLEM[d.eylem] ?? d.eylem}</TH>
              <TH className="text-xs">{d.tablo}</TH>
              <TH className="max-w-md text-xs text-muted-foreground">
                {d.eski != null && <span className="block line-through opacity-70">{d.tablo==="urunler"&&"satis_fiyati_kurus" in Object(d.eski)?"Satış fiyatı "+tl(Number((d.eski as Record<string,unknown>).satis_fiyati_kurus))+" · "+ozet(d.eski):ozet(d.eski)}</span>}
                <span className="block">{d.tablo==="urunler"&&"satis_fiyati_kurus" in Object(d.yeni)?"Satış fiyatı "+tl(Number((d.yeni as Record<string,unknown>).satis_fiyati_kurus))+" · "+ozet(d.yeni):ozet(d.yeni)}</span>
              </TH>
            </TSatir>
          ))}
        </TGovde>
      </Tablo>
    </>
  );
}
