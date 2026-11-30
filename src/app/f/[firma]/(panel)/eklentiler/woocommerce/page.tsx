import Link from "next/link";
import { env } from "@/lib/env";
import { coz } from "@/lib/sifreleme";
import {
  kiraciGetir,
  kiraciOku,
  izinVar,
  sayfaIzni,
} from "@/modules/kiraci/baglam";
import { tanimlar } from "@/modules/stok/servis";
import {
  eslesmeSayisi,
  magazaGetir,
  sonSiparisler,
} from "@/modules/woocommerce/servis";
import { tl } from "@/lib/para";
import {
  Kart,
  KartAciklama,
  KartAdi,
  KartBaslik,
  KartIcerik,
  Rozet,
  SayfaBasligi,
  Uyari,
} from "@/components/ui";
import {
  GecmisAlFormu,
  Kopyala,
  MagazaFormu,
  MagazaIslemleri,
  UrunAktarFormu,
  YenidenDene,
} from "./formlar";

export const metadata = { title: "E-ticaret" };

const zaman = (d: Date | null) =>
  d
    ? d.toLocaleString("tr-TR", {
        timeZone: "Europe/Istanbul",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "henüz yok";
const DURUM = {
  aktarildi: ["Aktarıldı", "basari"],
  eslesmeyen_urun: ["Kontrol gerekli", "uyari"],
  hata: ["Hata", "tehlike"],
} as const;

export default async function WooCommerce({
  params,
}: {
  params: Promise<{ firma: string }>;
}) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "eklentiler");
  const veri = await kiraciOku(k, async (tx) => {
    const m = await magazaGetir(tx);
    const t = await tanimlar(tx);
    return {
      m,
      depolar: t.depolar.map((d) => ({ id: d.id, ad: d.ad })),
      siparisler: m ? await sonSiparisler(tx, m.id) : [],
      eslesme: m ? await eslesmeSayisi(tx, m.id) : 0,
    };
  });
  const { m } = veri;
  const duzenler = izinVar(k, "eklentiler", "duzenle") && !k.saltOkunur;
  const acik = k.aktifEklentiler.has("woocommerce");
  const webhookAdresi = m
    ? `${env().APP_URL.replace(/\/$/, "")}/api/eticaret/woocommerce/${m.id}`
    : "";

  return (
    <>
      <SayfaBasligi
        baslik="E-ticaret · WooCommerce"
        aciklama="Ürünler, stok, fiyat ve siparişler mağazanızla ERP arasında 5 dakikada bir (webhook ile anında) senkronlanır."
      />
      {!acik && (
        <Uyari tur="uyari" className="mb-4">
          WooCommerce eklentisi kapalı; Eklentiler sayfasından açın (Pro ve
          İşletme paketlerinde).
        </Uyari>
      )}
      {m?.sonHata && (
        <Uyari tur="hata" className="mb-4">
          Son hata ({zaman(m.sonHataAt)}): {m.sonHata}
        </Uyari>
      )}

      {!m && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Kart>
            <KartBaslik>
              <KartAdi>Ne yapar?</KartAdi>
            </KartBaslik>
            <KartIcerik>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li>
                  <b className="text-foreground">Ürünler:</b> mağazadaki ürün ve
                  varyasyonlar stok koduyla ERP ürünlerine eşleşir, eksikler
                  açılır.
                </li>
                <li>
                  <b className="text-foreground">Stok:</b> ERP'de satış, alış ya
                  da sayım olunca mağazadaki stok kendiliğinden güncellenir;
                  mağazada olmayan ürün satılmaz.
                </li>
                <li>
                  <b className="text-foreground">Fiyat (isteğe bağlı):</b>{" "}
                  ERP'deki KDV dahil satış fiyatı mağazaya yazılır.
                </li>
                <li>
                  <b className="text-foreground">Siparişler:</b> ödenen
                  siparişler müşterisi (cari), ürünleri, kargo ücreti ve
                  KDV'siyle satış siparişi ya da faturası olarak gelir; aynı
                  sipariş iki kez yazılmaz.
                </li>
                <li>
                  <b className="text-foreground">Güvenlik:</b> anahtarlar
                  şifreli saklanır, yalnız https ile bağlanılır.
                </li>
              </ul>
            </KartIcerik>
          </Kart>
          {duzenler && acik && (
            <Kart>
              <KartBaslik>
                <KartAdi>Mağazayı bağla</KartAdi>
                <KartAciklama>Kaydetmeden önce bağlantı denenir.</KartAciklama>
              </KartBaslik>
              <KartIcerik>
                <MagazaFormu mevcut={null} depolar={veri.depolar} />
              </KartIcerik>
            </Kart>
          )}
        </div>
      )}

      {m && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {m && (
              <Kart>
                <KartBaslik>
                  <KartAdi className="flex flex-wrap items-center gap-2">
                    {m.ad}
                    <Rozet tur={m.aktif ? "basari" : "gri"}>
                      {m.aktif ? "Senkron açık" : "Durduruldu"}
                    </Rozet>
                  </KartAdi>
                  <KartAciklama>
                    <a
                      href={m.siteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      {m.siteUrl}
                    </a>
                  </KartAciklama>
                </KartBaslik>
                <KartIcerik className="space-y-4">
                  <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Eşleşen ürün
                      </dt>
                      <dd className="font-semibold tabular-nums">
                        {veri.eslesme}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Son sipariş senkronu
                      </dt>
                      <dd className="text-xs">
                        {m.siparisAl ? zaman(m.sonSiparisSenkron) : "kapalı"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Son stok gönderimi
                      </dt>
                      <dd className="text-xs">
                        {m.stokGonder || m.fiyatGonder
                          ? zaman(m.sonStokSenkron)
                          : "kapalı"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Son ürün aktarımı
                      </dt>
                      <dd className="text-xs">{zaman(m.sonUrunAktarim)}</dd>
                    </div>
                  </dl>
                  {duzenler && acik && <MagazaIslemleri aktif={m.aktif} />}
                </KartIcerik>
              </Kart>
            )}

            {m && duzenler && acik && (
              <Kart>
                <KartBaslik>
                  <KartAdi>Ürünler</KartAdi>
                  <KartAciklama>
                    Mağazadaki ürünler stok koduyla (SKU) ERP ürünlerine
                    eşleştirilir; eşleşmeyenler yeni ürün olarak açılır.
                    Varyasyonlar ayrı ürün olur. Senkron yalnız eşleşmiş
                    ürünlerde çalışır.
                  </KartAciklama>
                </KartBaslik>
                <KartIcerik>
                  <UrunAktarFormu />
                </KartIcerik>
              </Kart>
            )}

            {m && (
              <Kart>
                <KartBaslik className="flex flex-row flex-wrap items-end justify-between gap-3">
                  <div>
                    <KartAdi>Son web siparişleri</KartAdi>
                    <KartAciklama>
                      Bekleyen ödeme, iptal ve başarısız siparişler alınmaz.
                    </KartAciklama>
                  </div>
                  {duzenler && acik && <GecmisAlFormu />}
                </KartBaslik>
                <KartIcerik>
                  {veri.siparisler.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      Henüz sipariş alınmadı.
                    </p>
                  ) : (
                    <ul className="divide-y text-sm">
                      {veri.siparisler.map((s) => {
                        const [ad, tur] = DURUM[
                          s.durum as keyof typeof DURUM
                        ] ?? [s.durum, "gri"];
                        return (
                          <li
                            key={s.id}
                            className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5"
                          >
                            <span className="font-mono text-xs text-muted-foreground">
                              #{s.uzakNo}
                            </span>
                            <span className="font-medium">
                              {s.musteri ?? "—"}
                            </span>
                            <Rozet tur={tur}>{ad}</Rozet>
                            {s.uzakDurum && (
                              <Rozet tur="gri">{s.uzakDurum}</Rozet>
                            )}
                            <span className="ml-auto tabular-nums">
                              {tl(s.toplamKurus)}
                            </span>
                            {s.belgeId && (
                              <Link
                                href={`${k.taban}/belgeler/${s.belgeId}`}
                                className="text-xs text-primary"
                              >
                                Belge →
                              </Link>
                            )}
                            {s.not && (
                              <span className="w-full text-xs text-muted-foreground">
                                {s.not}
                              </span>
                            )}
                            {s.durum === "hata" && duzenler && (
                              <YenidenDene id={s.id} />
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </KartIcerik>
              </Kart>
            )}
          </div>

          <div className="space-y-6">
            {duzenler && acik && (
              <Kart>
                <KartBaslik>
                  <KartAdi>Bağlantı ayarları</KartAdi>
                  <KartAciklama>
                    Kaydetmeden önce bağlantı denenir.
                  </KartAciklama>
                </KartBaslik>
                <KartIcerik>
                  <MagazaFormu
                    mevcut={
                      m
                        ? {
                            ad: m.ad,
                            siteUrl: m.siteUrl,
                            depoId: m.depoId,
                            stokGonder: m.stokGonder,
                            fiyatGonder: m.fiyatGonder,
                            siparisAl: m.siparisAl,
                            siparisBelgeTuru: m.siparisBelgeTuru,
                          }
                        : null
                    }
                    depolar={veri.depolar}
                  />
                </KartIcerik>
              </Kart>
            )}
            {m && duzenler && (
              <Kart>
                <KartBaslik>
                  <KartAdi>Anında sipariş (webhook)</KartAdi>
                  <KartAciklama>
                    İsteğe bağlı: siparişlerin 5 dakika beklemeden gelmesi için
                    WooCommerce → Ayarlar → Gelişmiş → Web kancaları'nda
                    "Sipariş oluşturuldu" ve "Sipariş güncellendi" için iki web
                    kancası ekleyin.
                  </KartAciklama>
                </KartBaslik>
                <KartIcerik className="space-y-3">
                  <Kopyala etiket="Teslim adresi" metin={webhookAdresi} />
                  <Kopyala
                    etiket="Gizli anahtar"
                    metin={coz(m.webhookGizliSifreli)}
                  />
                </KartIcerik>
              </Kart>
            )}
          </div>
        </div>
      )}
    </>
  );
}
