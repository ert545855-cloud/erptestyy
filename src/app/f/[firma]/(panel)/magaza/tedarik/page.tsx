import { sql } from "drizzle-orm";
import {
  Alan,
  Dugme,
  DugmeBaglanti,
  Girdi,
  Kart,
  Rozet,
  Secim,
} from "@/components/ui";
import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { tedarikIsle } from "./actions";

export const metadata = { title: "Dropshipping tedarikçisi" };

type Siparis = {
  belge_id: string;
  belge_no: string;
  ad: string;
  adres: string;
  il: string;
  ilce: string;
  ulke: string;
  posta_kodu: string;
  durum: string | null;
  takip: string | null;
  odeme_hazir: boolean;
};

export default async function Tedarik({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{ sonuc?: string }>;
}) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ayarlar", "duzenle");
  sayfaIzni(k, "satis", "duzenle");
  const { sonuc } = await searchParams;
  const { baglanti, urunler, siparisler } = await kiraciOku(k, async (tx) => ({
    baglanti: (
      await tx.execute<{ aktif: boolean }>(
        sql`select son_gecerlilik>now() as aktif from erp.cj_baglantilari`,
      )
    )[0],
    urunler: await tx.execute<{
      urun_id: string;
      ad: string;
      tedarik_ref: string | null;
      tedarik_stok: number;
    }>(sql`select m.urun_id,u.ad,m.tedarik_ref,m.tedarik_stok from erp.magaza_urunleri m
      join erp.urunler u on u.id=m.urun_id and u.firma_id=m.firma_id where u.aktif and u.deleted_at is null order by u.ad`),
    siparisler:
      await tx.execute<Siparis>(sql`select s.belge_id,b.belge_no,s.ad,s.adres,s.il,s.ilce,s.ulke,s.posta_kodu,g.durum,g.takip,
      (s.odeme_yontemi='kapida' or o.durum='odendi') as odeme_hazir from erp.magaza_siparisleri s
      join erp.belgeler b on b.id=s.belge_id and b.firma_id=s.firma_id
      left join erp.cj_gonderileri g on g.belge_id=s.belge_id and g.firma_id=s.firma_id
      left join erp.odeme_linkleri o on o.id=s.odeme_linki_id and o.firma_id=s.firma_id
      where b.durum<>'iptal' and exists(select 1 from erp.magaza_kalemleri l where l.belge_id=s.belge_id and l.firma_id=s.firma_id and l.tedarik_ref is not null)
      order by b.created_at desc`),
  }));
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <DugmeBaglanti tur="hayalet" href={k.taban + "/magaza"}>
        Mağaza yönetimi
      </DugmeBaglanti>
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Dropshipping</h1>
        <p className="mt-1 text-muted-foreground">
          CJdropshipping varyantlarını ürünlerine bağla, stoklarını al ve
          tedarik siparişlerini yönet.
        </p>
      </header>
      {sonuc && (
        <p role="status" className="rounded-lg border bg-card p-3">
          {sonuc}
        </p>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        <Kart className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">CJ hesabı</h2>
            <Rozet>{baglanti?.aktif ? "Bağlı" : "Bağlantı gerekli"}</Rozet>
          </div>
          <a
            href="https://www.cjdropshipping.com/my.html#/authorize/API"
            className="text-sm text-primary underline"
          >
            CJ hesabından API anahtarı al
          </a>
          <form action={tedarikIsle} className="space-y-3">
            <input type="hidden" name="islem" value="bagla" />
            <Alan etiket="API anahtarı" ad="apiKey">
              <Girdi
                type="password"
                id="apiKey"
                name="apiKey"
                autoComplete="off"
                required
                maxLength={200}
              />
            </Alan>
            <Dugme disabled={k.saltOkunur}>
              {baglanti ? "Bağlantıyı yenile" : "Hesabı bağla"}
            </Dugme>
          </form>
        </Kart>
        <Kart className="space-y-4 p-5">
          <h2 className="text-xl font-semibold">Ürün eşleştirme</h2>
          <form action={tedarikIsle} className="space-y-3">
            <input type="hidden" name="islem" value="esle" />
            <Alan etiket="Mağaza ürünü" ad="urun">
              <Secim id="urun" name="urun" required>
                {urunler.map((u) => (
                  <option value={u.urun_id} key={u.urun_id}>
                    {u.ad}
                    {u.tedarik_ref
                      ? " · " + u.tedarik_ref + " · " + u.tedarik_stok + " adet"
                      : ""}
                  </option>
                ))}
              </Secim>
            </Alan>
            <Alan etiket="CJ varyant kimliği (VID)" ad="vid">
              <Girdi name="vid" id="vid" required maxLength={50} />
            </Alan>
            <Dugme
              disabled={k.saltOkunur || !baglanti?.aktif || !urunler.length}
            >
              Eşleştir ve stok al
            </Dugme>
          </form>
        </Kart>
      </div>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Tedarik siparişleri</h2>
        {!siparisler.length && (
          <Kart className="p-5 text-muted-foreground">
            CJ varyantı içeren siparişler burada görünür.
          </Kart>
        )}
        {siparisler.map((s) => (
          <Kart key={s.belge_id} className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>
                {s.belge_no} · {s.ad}
              </strong>
              <Rozet>
                {s.durum ||
                  (s.odeme_hazir ? "İletime hazır" : "Ödeme bekleniyor")}
              </Rozet>
            </div>
            <p className="text-sm">{s.adres}</p>
            {s.takip && <p>Kargo takip numarası · {s.takip}</p>}
            {s.durum && s.durum !== "Reddedildi" ? (
              <form action={tedarikIsle}>
                <input type="hidden" name="islem" value="takip" />
                <input type="hidden" name="belge" value={s.belge_id} />
                <Dugme
                  tur="cerceve"
                  disabled={k.saltOkunur || !baglanti?.aktif}
                >
                  CJ durumunu sorgula
                </Dugme>
              </form>
            ) : (
              s.odeme_hazir && (
                <form action={tedarikIsle} className="space-y-3">
                  <input type="hidden" name="islem" value="ilet" />
                  <input type="hidden" name="belge" value={s.belge_id} />
                  <div className="grid gap-3 sm:grid-cols-3">
                    {[
                      ["shippingCountryCode", "Ülke kodu", s.ulke, 2],
                      [
                        "shippingCountry",
                        "Ülke adı",
                        s.ulke === "TR" ? "Turkey" : "",
                        50,
                      ],
                      ["shippingProvince", "İl / eyalet", s.il, 50],
                      ["shippingCity", "Şehir / ilçe", s.ilce, 50],
                      ["shippingZip", "Posta kodu", s.posta_kodu, 20],
                      ["logisticName", "CJ kargo hizmeti", "", 50],
                    ].map(([ad, etiket, deger, max]) => (
                      <label key={ad} className="space-y-1 text-sm">
                        {etiket}
                        <Girdi
                          name={String(ad)}
                          defaultValue={deger}
                          maxLength={Number(max)}
                          required={ad !== "shippingZip"}
                        />
                      </label>
                    ))}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Sipariş Çin deposundan oluşturulur. Tedarikçi ödemesini CJ
                    hesabında tamamlarsın.
                  </p>
                  <Dugme disabled={k.saltOkunur || !baglanti?.aktif}>
                    CJ siparişi oluştur
                  </Dugme>
                </form>
              )
            )}
          </Kart>
        ))}
      </section>
    </div>
  );
}
