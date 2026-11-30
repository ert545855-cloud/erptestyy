import Link from "next/link";
import { firmaListesi } from "@/modules/admin/servis";
import { env } from "@/lib/env";
import { Dugme, Girdi, Rozet, Tablo, TB, TBaslik, TGovde, TH, TSatir } from "@/components/ui";
import { tarihYazi } from "@/lib/tarih";

export const dynamic = "force-dynamic";

export default async function Firmalar({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const l = await firmaListesi(q);
  const t = env().TENANT_MODE === "subdomain" ? "" : "/admin";
  return (
    <>
      <h1 className="mb-4 text-2xl font-semibold">Firmalar ({l.length})</h1>
      <form className="mb-4 flex gap-2">
        <Girdi name="q" defaultValue={q} placeholder="Ad, alt alan adı, e-posta…" className="max-w-sm" />
        <Dugme type="submit" tur="ikincil">Ara</Dugme>
      </form>
      <Tablo>
        <TBaslik>
          <TSatir>
            <TB>Firma</TB>
            <TB>Paket</TB>
            <TB>Abonelik</TB>
            <TB>Durum</TB>
            <TB className="text-right">Kullanıcı</TB>
            <TB>Kayıt</TB>
          </TSatir>
        </TBaslik>
        <TGovde>
          {l.map((f) => (
            <TSatir key={f.id}>
              <TH>
                <Link href={`${t}/firmalar/${f.id}`} className="font-medium hover:underline">{f.ad}</Link>
                <span className="block text-xs text-muted-foreground">{f.slug} · {f.eposta}</span>
              </TH>
              <TH>{f.paket} {f.periyot === "yillik" && <span className="text-xs">(yıllık)</span>}</TH>
              <TH>
                <Rozet tur={f.abonelik === "aktif" ? "basari" : f.abonelik === "deneme" ? "varsayilan" : f.abonelik === "gecikmede" ? "uyari" : "tehlike"}>{f.abonelik}</Rozet>
                {f.abonelik === "deneme" && <span className="block text-xs text-muted-foreground">{tarihYazi(f.denemeBitis)}</span>}
              </TH>
              <TH><Rozet tur={f.durum === "aktif" ? "basari" : "tehlike"}>{f.durum}</Rozet></TH>
              <TH className="text-right">{f.kullaniciSayisi}</TH>
              <TH>{tarihYazi(f.olusturma)}</TH>
            </TSatir>
          ))}
        </TGovde>
      </Tablo>
    </>
  );
}
