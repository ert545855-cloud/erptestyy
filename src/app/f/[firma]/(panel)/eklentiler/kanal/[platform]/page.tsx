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
import { notFound } from "next/navigation";
import { eslesmeSayisi, kimlikCoz, magazaGetir, sonSiparisler } from "@/modules/eticaret/cekirdek";
import { kanalHaritasi } from "@/modules/eticaret/kanallar";
import { kesintiAyari } from "@/modules/eticaret/kanal";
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
  KesintiFormu,
} from "../formlar";

export async function generateMetadata({ params }: { params: Promise<{ platform: string }> }) {
  return { title: kanalHaritasi.get((await params).platform)?.ad ?? "E-ticaret" };
}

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

const YETKI_MESAJI: Record<string, { tur: "basari" | "hata" | "uyari"; metin: string }> = {
  ok: { tur: "basari", metin: "İdeasoft yetkisi alındı; senkron başladı. Şimdi ürünleri içe aktarabilirsiniz." },
  reddedildi: { tur: "uyari", metin: "İdeasoft'ta yetki verilmedi." },
  gecersiz: { tur: "hata", metin: "Yetki isteğinin süresi dolmuş ya da başka bir oturuma ait; tekrar deneyin." },
  "once-kaydet": { tur: "uyari", metin: "Önce mağaza bilgilerini kaydedin, sonra yetki verin." },
  hata: { tur: "hata", metin: "İdeasoft belirteç vermedi; Client ID/Secret ve yönlendirme adresini kontrol edin." },
};

export default async function KanalSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string; platform: string }>;
  searchParams: Promise<{ yetki?: string }>;
}) {
  const p = await params;
  const yetkiSonucu = YETKI_MESAJI[(await searchParams).yetki ?? ""];
  const kanal = kanalHaritasi.get(p.platform);
  if (!kanal) notFound();
  const k = await kiraciGetir(p.firma);
  sayfaIzni(k, "eklentiler");
  const veri = await kiraciOku(k, async (tx) => {
    const m = await magazaGetir(tx, kanal.platform);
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
  const acik = k.aktifEklentiler.has(kanal.platform);
  const webhookAdresi =
    m && kanal.webhook
      ? `${env().APP_URL.replace(/\/$/, "")}/api/eticaret/${kanal.platform}/${m.id}`
      : "";
  const acikKimlik: Record<string, string> = {};
  if (m && duzenler) {
    try {
      const kimlik = kimlikCoz(m);
      for (const a of kanal.kimlikAlanlari) if (a.acik) acikKimlik[a.ad] = kimlik[a.ad] ?? "";
    } catch {
      // Çözülemeyen eski kayıt: alanlar boş gösterilir, kullanıcı yeniden girer
    }
  }
  const yardim = kanal.yardim.map((y) => y.replace("{DONUS}", `${env().APP_URL.replace(/\/$/, "")}/api/eticaret/${kanal.platform}/donus`));
  let oauthYetkili = false;
  if (m && kanal.platform === "ideasoft") {
    try {
      oauthYetkili = !!kimlikCoz(m).yenileme;
    } catch {
      oauthYetkili = false;
    }
  }
  const alanlar = kanal.kimlikAlanlari.map(({ ad, etiket, tip, ipucu, acik, istegeBagli }) => ({ ad, etiket, tip, ipucu, acik, istegeBagli }));

  return (
    <>
      <SayfaBasligi
        baslik={`E-ticaret · ${kanal.ad}`}
        aciklama={`Ürünler, stok${kanal.fiyatGonderir ? ", fiyat" : ""} ve siparişler ${kanal.ad} ile ERP arasında 5 dakikada bir${kanal.webhook ? " (webhook ile anında)" : ""} senkronlanır.`}
      >
        <Link href={`${k.taban}/eklentiler/kanal`} className="text-sm text-primary">
          ← Tüm kanallar
        </Link>
      </SayfaBasligi>
      {!acik && (
        <Uyari tur="uyari" className="mb-4">
          {kanal.ad} eklentisi kapalı; Eklentiler sayfasından açın (Pro ve
          İşletme paketlerinde).
        </Uyari>
      )}
      {yetkiSonucu && (
        <Uyari tur={yetkiSonucu.tur} className="mb-4">
          {yetkiSonucu.metin}
        </Uyari>
      )}
      {m && kanal.platform === "ideasoft" && (
        <Kart className="mb-4">
          <KartIcerik className="flex flex-wrap items-center justify-between gap-3 pt-6">
            <div className="text-sm">
              <b>İdeasoft yetkisi:</b>{" "}
              {oauthYetkili ? <Rozet tur="basari">verildi</Rozet> : <Rozet tur="uyari">bekleniyor</Rozet>}
              <p className="mt-1 text-muted-foreground">
                {oauthYetkili
                  ? "Yetki 2 ayda bir kendiliğinden yenilenir. Mağaza yöneticisi değiştiyse yeniden verebilirsiniz."
                  : "Mağaza bilgileri kayıtlı. Senkronun başlaması için İdeasoft'ta mağaza yöneticisi olarak onay verin."}
              </p>
            </div>
            {duzenler && (
              <a href={`/api/eticaret/ideasoft/yetki?firma=${encodeURIComponent(p.firma)}`} className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90">
                {oauthYetkili ? "Yetkiyi yenile" : "İdeasoft'ta yetki ver"}
              </a>
            )}
          </KartIcerik>
        </Kart>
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
                  <b className="text-foreground">Ürünler:</b> {kanal.ad}&apos;daki ürün ve
                  varyantlar stok kodu ya da barkodla ERP ürünlerine eşleşir,
                  eksikler açılır.
                </li>
                <li>
                  <b className="text-foreground">Stok:</b> ERP'de satış, alış ya
                  da sayım olunca {kanal.ad}&apos;daki stok kendiliğinden güncellenir;
                  elde olmayan ürün satılmaz.
                </li>
                <li>
                  <b className="text-foreground">Fiyat (isteğe bağlı):</b>{" "}
                  ERP&apos;deki KDV dahil satış fiyatı {kanal.ad}&apos;a yazılır.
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
                <li>
                  <b className="text-foreground">Bağlantı:</b> {kanal.aciklama}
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
                <MagazaFormu
                  platform={kanal.platform}
                  kanalAdi={kanal.ad}
                  alanlar={alanlar}
                  yardim={yardim}
                  fiyatGonderir={kanal.fiyatGonderir}
                  mevcut={null}
                  depolar={veri.depolar}
                />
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
                  {duzenler && acik && <MagazaIslemleri platform={kanal.platform} aktif={m.aktif} hakedis={!!kanal.hakedisler} />}
                </KartIcerik>
              </Kart>
            )}

            {m && duzenler && acik && (
              <Kart>
                <KartBaslik>
                  <KartAdi>Ürünler</KartAdi>
                  <KartAciklama>
                    {kanal.ad}&apos;daki ürünler stok kodu ya da barkodla ERP
                    ürünlerine eşleştirilir; eşleşmeyenler yeni ürün olarak
                    açılır. Varyantlar ayrı ürün olur. Senkron yalnız eşleşmiş
                    ürünlerde çalışır.
                  </KartAciklama>
                </KartBaslik>
                <KartIcerik>
                  <UrunAktarFormu platform={kanal.platform} />
                </KartIcerik>
              </Kart>
            )}

            {m && (
              <Kart>
                <KartBaslik className="flex flex-row flex-wrap items-end justify-between gap-3">
                  <div>
                    <KartAdi>Son {kanal.ad} siparişleri</KartAdi>
                    <KartAciklama>
                      Ödemesi bekleyen, iptal edilen ve tedarik edilemeyen siparişler alınmaz.
                    </KartAciklama>
                  </div>
                  {duzenler && acik && <GecmisAlFormu platform={kanal.platform} />}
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
                              <YenidenDene platform={kanal.platform} id={s.id} />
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
                    platform={kanal.platform}
                    kanalAdi={kanal.ad}
                    alanlar={alanlar}
                    yardim={yardim}
                    fiyatGonderir={kanal.fiyatGonderir}
                    mevcut={
                      m
                        ? {
                            ad: m.ad,
                            kimlik: acikKimlik,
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
                  <KartAdi>Kârlılık ayarları</KartAdi>
                  <KartAciklama>Net kâr ve nakit akışı tahmini için komisyon, kargo ve ödeme günü.</KartAciklama>
                </KartBaslik>
                <KartIcerik>
                  <KesintiFormu platform={kanal.platform} deger={kesintiAyari(m.ayarlar)} hakedisVar={!!kanal.hakedisler} />
                </KartIcerik>
              </Kart>
            )}
            {m && duzenler && kanal.webhook && (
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
                    metin={(() => {
                      try {
                        return coz(m.webhookGizliSifreli);
                      } catch {
                        return "Okunamadı: bağlantıyı yeniden kaydedin";
                      }
                    })()}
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
