import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { kdvOranlari, urunler } from "@/db/schema";
import { izinVar, kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { listelemeMagazalari, urunListelemeleri } from "@/modules/eticaret/listeleme-servis";
import { asistanAcik } from "@/modules/asistan/servis";
import { Rozet, SayfaBasligi, Tablo, TB, TBaslik, TGovde, TH, TSatir, Uyari } from "@/components/ui";
import { ListelemeFormu } from "./form";

export const metadata = { title: "Pazaryerinde yayınla" };

const DURUM: Record<string, { tur: "basari" | "uyari" | "tehlike" | "gri"; ad: string }> = {
  yayinda: { tur: "basari", ad: "Yayında" },
  gonderildi: { tur: "uyari", ad: "Onay bekliyor" },
  hata: { tur: "tehlike", ad: "Hata" },
  taslak: { tur: "gri", ad: "Taslak" },
};

export default async function PazaryeriYayinla({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "stok");
  const v = await kiraciOku(k, async (tx) => {
    const [u] = await tx
      .select({ id: urunler.id, ad: urunler.ad, aciklama: urunler.aciklama, stokKodu: urunler.stokKodu, barkod: urunler.barkod, satis: urunler.satisFiyatiKurus, kdvDahil: urunler.kdvDahil, kdv: kdvOranlari.oran, gorsel: urunler.gorselUrl })
      .from(urunler)
      .innerJoin(kdvOranlari, eq(kdvOranlari.id, urunler.kdvOraniId))
      .where(and(eq(urunler.id, id), isNull(urunler.deletedAt)));
    if (!u) return null;
    return { u, magazalar: await listelemeMagazalari(tx), kayitlar: await urunListelemeleri(tx, id) };
  });
  if (!v) notFound();
  const { u, magazalar, kayitlar } = v;
  const satisTl = (u.kdvDahil ? u.satis : Math.round(u.satis * (1 + u.kdv / 100))) / 100;
  const duzenler = izinVar(k, "stok", "duzenle") && !k.saltOkunur;

  return (
    <>
      <SayfaBasligi baslik="Pazaryerinde yayınla" aciklama={`${u.ad} · ${u.stokKodu}`}>
        <Link href={`${k.taban}/urunler/${id}`} className="text-sm text-primary hover:underline">
          ← Ürüne dön
        </Link>
      </SayfaBasligi>
      {kayitlar.length > 0 && (
        <div className="mb-6">
          <Tablo>
            <TBaslik>
              <TSatir>
                <TB>Mağaza</TB>
                <TB>Kategori</TB>
                <TB>Durum</TB>
              </TSatir>
            </TBaslik>
            <TGovde>
              {kayitlar.map((r) => (
                <TSatir key={r.id}>
                  <TH>{r.magaza}</TH>
                  <TH className="max-w-md truncate">{r.kategoriAdi ?? r.kategoriId}</TH>
                  <TH>
                    <span className="flex flex-wrap items-center gap-2">
                      <Rozet tur={DURUM[r.durum]?.tur ?? "gri"}>{DURUM[r.durum]?.ad ?? r.durum}</Rozet>
                      {r.hata && <span className="text-xs text-destructive">{r.hata}</span>}
                    </span>
                  </TH>
                </TSatir>
              ))}
            </TGovde>
          </Tablo>
        </div>
      )}
      {duzenler ? (
        <ListelemeFormu
          urun={{ id: u.id, ad: u.ad, aciklama: u.aciklama, satisTl, gorsel: u.gorsel, barkod: u.barkod || u.stokKodu }}
          magazalar={magazalar.map((m) => ({ id: m.id, ad: m.ad, platform: m.platform, markaListesi: m.markaListesi, ekAlanlar: m.ekAlanlar }))}
          kayitlar={kayitlar.map((r) => ({
            magazaId: r.magazaId,
            kategoriId: r.kategoriId,
            kategoriAdi: r.kategoriAdi,
            markaId: r.markaId,
            markaAdi: r.markaAdi,
            baslik: r.baslik,
            aciklama: r.aciklama,
            ozellikler: r.ozellikler,
            ek: Object.fromEntries(Object.entries(r.ek).filter(([a]) => a !== "barkod")),
          }))}
          yapayZeka={asistanAcik()}
        />
      ) : (
        <Uyari tur="uyari">Ürün göndermek için stok düzenleme yetkisi gerekir.</Uyari>
      )}
    </>
  );
}
