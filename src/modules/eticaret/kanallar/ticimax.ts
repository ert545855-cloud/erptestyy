import "server-only";
import { z } from "zod";
import { disAdresDogrula } from "@/lib/dis-adres";
import { ekOku, KanalHatasi, sayi, tlKurus, type Kanal, type Kimlik, type OrtakSiparis, type UrunAdayi } from "../kanal";
import { liste, soapCagir } from "./soap";

/**
 * Ticimax web servisleri (WCF/SOAP): https://<site>/Servis/UrunServis.svc ve SiparisServis.svc.
 * Kimlik: site adresi + Ticimax panelinden alınan web servis yetki kodu (UyeKodu).
 * Parametre adları, ad alanları ve alan sırası sitenin kendi WSDL'inden okunur.
 */
const servis = (k: Kimlik, ad: "UrunServis" | "SiparisServis") => `${new URL(k.siteUrl!).origin}/Servis/${ad}.svc`;
const ADI = "Ticimax";

type Varyasyon = { ID: string; StokKodu?: string; Barkod?: string; StokAdedi?: string; SatisFiyati?: string; IndirimliFiyati?: string; KdvDahil?: string; KdvOrani?: string; ParaBirimiID?: string; Aktif?: string };
type UrunKarti = { ID: string; UrunAdi?: string; Aktif?: string; Resimler?: { string?: string[] }; Varyasyonlar?: { Varyasyon?: Varyasyon[] } };
type Adres = { Adres?: string; AliciAdi?: string; AliciTelefon?: string; Il?: string; Ilce?: string; PostaKodu?: string; FirmaAdi?: string; VergiDairesi?: string; VergiNo?: string; isKurumsal?: string };
type SiparisUrun = { UrunID?: string; UrunKartiID?: string; StokKodu?: string; Barkod?: string; UrunAdi?: string; Adet?: string; Tutar?: string; KdvOrani?: string; KdvTutari?: string };
type WebSiparis = {
  ID: string;
  SiparisNo?: string;
  SiparisKodu?: string;
  SiparisTarihi?: string;
  SiparisDurumu?: string;
  OdemeDurumu?: string;
  AdiSoyadi?: string;
  Mail?: string;
  SiparisToplamTutari?: string;
  ToplamTutar?: string;
  KargoTutari?: string;
  IndirimTutari?: string;
  SiparisNotu?: string;
  TeslimatAdresi?: Adres;
  FaturaAdresi?: Adres;
  Urunler?: { WebSiparisUrun?: SiparisUrun[] };
  Odemeler?: { WebSiparisOdeme?: { OdemeDurumu?: string }[] };
};

const DURUMLAR: Record<string, string> = {
  "0": "Ön sipariş",
  "1": "Onay bekliyor",
  "2": "Onaylandı",
  "3": "Ödeme bekliyor",
  "4": "Paketleniyor",
  "5": "Tedarik ediliyor",
  "6": "Kargoya verildi",
  "7": "Teslim edildi",
  "8": "İptal edildi",
  "9": "İade edildi",
};
const ALINIR = new Set(["2", "4", "5", "6", "7"]);
const evet = (v: string | undefined) => v === "true" || v === "1";
const ticimaxTarih = (v: string | undefined) => {
  // WCF tarihleri saat dilimsiz gelir: Türkiye saati kabul edilir
  if (!v) return new Date();
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v}+03:00`);
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

/** Ticimax satır tutarının KDV dahil/hariç olduğunu sipariş toplamıyla kıyaslayarak bulur */
function satirToplamlari(s: WebSiparis): { satirlar: { u: SiparisUrun; toplam: number; kdv: number }[] } {
  const urunler = s.Urunler?.WebSiparisUrun ?? [];
  const kargo = sayi(s.KargoTutari);
  const indirim = sayi(s.IndirimTutari);
  const hedef = sayi(s.SiparisToplamTutari) || sayi(s.ToplamTutar);
  const a = urunler.map((u) => (sayi(u.Tutar) + sayi(u.KdvTutari)) * sayi(u.Adet)); // birim KDV hariç
  const b = urunler.map((u) => sayi(u.Tutar) * sayi(u.Adet)); // birim KDV dahil
  const fark = (l: number[]) => Math.abs(l.reduce((t, x) => t + x, 0) + kargo - indirim - hedef);
  const dahilBirim = hedef > 0 && fark(b) < fark(a);
  return {
    satirlar: urunler.map((u, i) => {
      const toplam = dahilBirim ? b[i]! : a[i]!;
      const oran = sayi(u.KdvOrani);
      return { u, toplam, kdv: toplam - toplam / (1 + oran / 100) };
    }),
  };
}

export function ticimaxSiparisi(s: WebSiparis): OrtakSiparis {
  const t = s.TeslimatAdresi ?? {};
  const f = s.FaturaAdresi ?? {};
  const durum = String(s.SiparisDurumu ?? "");
  const odendi = s.OdemeDurumu === "1" || (s.Odemeler?.WebSiparisOdeme ?? []).some((o) => o.OdemeDurumu === "1");
  const tarih = ticimaxTarih(s.SiparisTarihi);
  const { satirlar } = satirToplamlari(s);
  const kargo = sayi(s.KargoTutari);
  // Sipariş geneli indirim (kupon) satırlara oranla dağıtılır
  const ara = satirlar.reduce((t, x) => t + x.toplam, 0);
  const carpan = ara > 0 && sayi(s.IndirimTutari) > 0 ? Math.max(0, (ara - sayi(s.IndirimTutari)) / ara) : 1;
  const kurumsal = evet(f.isKurumsal) || !!f.FirmaAdi;
  return {
    uzakId: String(s.ID),
    no: String(s.SiparisNo || s.SiparisKodu || s.ID),
    durum: DURUMLAR[durum] ?? durum,
    alinir: ALINIR.has(durum) || (odendi && !["0", "8", "9"].includes(durum)),
    tarih,
    guncelleme: tarih,
    toplamTl: sayi(s.SiparisToplamTutari) || sayi(s.ToplamTutar),
    vergiDahil: true,
    musteri: {
      ad: (kurumsal && f.FirmaAdi) || s.AdiSoyadi || f.AliciAdi || t.AliciAdi || "",
      firma: f.FirmaAdi || null,
      eposta: s.Mail || null,
      telefon: f.AliciTelefon || t.AliciTelefon || null,
      adres: f.Adres || t.Adres || null,
      il: f.Il || t.Il || null,
      ilce: f.Ilce || t.Ilce || null,
      vergiNo: f.VergiNo || null,
      vergiDairesi: f.VergiDairesi || null,
    },
    teslimat: t.Adres ? { ad: t.AliciAdi || s.AdiSoyadi || "", telefon: t.AliciTelefon || null, adres: t.Adres, il: t.Il || null, ilce: t.Ilce || null, postaKodu: t.PostaKodu || null } : null,
    satirlar: satirlar.map(({ u, toplam, kdv }) => ({
      uzakUrunId: String(u.UrunKartiID ?? ""),
      uzakVaryasyonId: String(u.UrunID ?? ""),
      sku: u.StokKodu || null,
      barkod: u.Barkod || null,
      ad: u.UrunAdi || u.StokKodu || "Ürün",
      miktar: sayi(u.Adet),
      toplamTl: Math.round(toplam * carpan * 100) / 100,
      vergiTl: Math.round(kdv * carpan * 100) / 100,
      kdvOrani: u.KdvOrani ? sayi(u.KdvOrani) : null,
    })),
    ekSatirlar: kargo > 0 ? [{ ad: "Kargo", toplamTl: kargo }] : [],
    not: s.SiparisNotu ? `Müşteri notu: ${s.SiparisNotu}` : null,
  };
}

const SAYFA = 100;
const urunFiltresi = { Aktif: -1, Firsat: -1, Indirimli: -1, Vitrin: -1, KategoriID: 0, MarkaID: 0, UrunKartiID: 0, TedarikciID: 0, ToplamStokAdediBas: 0, ToplamStokAdediSon: 999_999_999 };
const urunSayfasi = (i: number) => ({ BaslangicIndex: i, KayitSayisi: SAYFA, SiralamaDeger: "ID", SiralamaDegeri: "ID", SiralamaYonu: "ASC" });

async function urunler(k: Kimlik, i: number): Promise<UrunKarti[]> {
  return liste<UrunKarti>(await soapCagir(servis(k, "UrunServis"), ADI, "SelectUrun", [k.uyeKodu, urunFiltresi, urunSayfasi(i)]), "UrunKarti");
}

export const ticimaxKanali: Kanal = {
  platform: "ticimax",
  ad: "Ticimax",
  aciklama: "Ticimax e-ticaret siteniz: ürün ve varyasyonlar, stok ve fiyat, ödenmiş/onaylı siparişler.",
  yardim: [
    "Ticimax yönetim panelinde Ayarlar → Web Servis (Entegrasyon) bölümünden web servis yetki kodunuzu (UyeKodu) alın; yoksa Ticimax destekten web servis erişimini açtırın.",
    "Yetki kodunun Ürün ve Sipariş servislerinde okuma/yazma iznine sahip olduğundan emin olun.",
    "Site adresinizi https:// ile tam yazın (ör. https://www.magazam.com).",
  ],
  kimlikAlanlari: [
    { ad: "siteUrl", etiket: "Site adresi", tip: "metin", acik: true, ipucu: "https://www.magazam.com" },
    { ad: "uyeKodu", etiket: "Web servis yetki kodu (UyeKodu)", tip: "gizli" },
  ],
  kimlikSemasi: z.object({
    siteUrl: z
      .string()
      .trim()
      .transform((v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`))
      .pipe(z.string().url("Geçerli bir site adresi girin."))
      .transform((v) => new URL(v).origin),
    uyeKodu: z.string().trim().min(6, "Yetki kodunu girin.").max(100),
  }),
  fiyatGonderir: true,
  siteAdresi: (k) => k.siteUrl!,

  async baglantiTesti(k) {
    await disAdresDogrula(k.siteUrl!, { yalnizHttps: true });
    const ilk = await urunler(k, 0);
    await soapCagir(servis(k, "SiparisServis"), ADI, "SelectSiparis", [
      k.uyeKodu,
      siparisFiltresi(new Date(Date.now() - 86_400_000)),
      { BaslangicIndex: 0, KayitSayisi: 1, SiralamaDegeri: "ID", SiralamaYonu: "DESC" },
    ]);
    return { bilgi: `${new URL(k.siteUrl!).host} · servisler erişilebilir${ilk.length ? ` · ürün okundu` : " · ürün bulunamadı"}` };
  },

  async *urunSayfalari(k) {
    for (let i = 0, sayfa = 0; sayfa < 300; sayfa++, i += SAYFA) {
      const kartlar = await urunler(k, i);
      const adaylar: UrunAdayi[] = [];
      for (const u of kartlar) {
        const resim = u.Resimler?.string?.[0] ?? null;
        for (const v of u.Varyasyonlar?.Varyasyon ?? []) {
          const kdv = sayi(v.KdvOrani);
          const dahil = evet(v.KdvDahil);
          const fiyat = sayi(v.IndirimliFiyati) > 0 ? sayi(v.IndirimliFiyati) : sayi(v.SatisFiyati);
          adaylar.push({
            uzakUrunId: String(u.ID),
            uzakVaryasyonId: String(v.ID),
            sku: v.StokKodu ?? "",
            barkod: v.Barkod || null,
            ad: u.UrunAdi ?? v.StokKodu ?? "Ürün",
            fiyatKurus: tlKurus(dahil ? fiyat : fiyat * (1 + kdv / 100)),
            stok: v.StokAdedi != null ? Math.floor(sayi(v.StokAdedi)) : null,
            kdvOrani: v.KdvOrani ? kdv : null,
            gorsel: resim && /^https?:/.test(resim) ? resim : null,
            uzakEk: JSON.stringify({ pb: Number(v.ParaBirimiID ?? 1) || 1, kd: dahil, kdv }),
          });
        }
      }
      yield adaylar;
      if (kartlar.length < SAYFA) break;
    }
  },

  async stokFiyatGonder(k, _a, degisimler) {
    const stoklar = degisimler.filter((d) => d.stok !== undefined && d.uzakVaryasyonId);
    for (let i = 0; i < stoklar.length; i += 100) {
      const parca = stoklar.slice(i, i + 100);
      await soapCagir(servis(k, "UrunServis"), ADI, "StokAdediGuncelle", [k.uyeKodu, parca.map((d) => ({ ID: Number(d.uzakVaryasyonId), StokAdedi: d.stok }))]);
    }
    for (const d of degisimler.filter((x) => x.fiyatKurus !== undefined && x.uzakVaryasyonId)) {
      const ek = ekOku(d.uzakEk) as { pb?: number; kd?: boolean; kdv?: number };
      const kdv = typeof ek.kdv === "number" ? ek.kdv : 20;
      const dahil = ek.kd !== false;
      const tl = d.fiyatKurus! / 100;
      const r = await soapCagir(servis(k, "UrunServis"), ADI, "VaryasyonGuncelle", [
        k.uyeKodu,
        { ID: Number(d.uzakVaryasyonId), SatisFiyati: Math.round((dahil ? tl : tl / (1 + kdv / 100)) * 100) / 100, KdvDahil: dahil, KdvOrani: kdv, ParaBirimiID: ek.pb ?? 1 },
        { SatisFiyatiGuncelle: true },
      ]);
      if (typeof r === "object" && r && "IsError" in r && String((r as { IsError?: string }).IsError) === "true") {
        throw new KanalHatasi(`Ticimax fiyatı kabul etmedi (${d.sku ?? d.uzakVaryasyonId}).`);
      }
    }
  },

  async *siparisSayfalari(k, _a, baslangic) {
    // Ödeme/durum sonradan değişebildiği için son 7 gün yeniden taranır (tekrarlar çekirdekte atlanır)
    const bas = new Date(Math.min(baslangic.getTime(), Date.now() - 7 * 86_400_000));
    for (let i = 0, sayfa = 0; sayfa < 50; sayfa++, i += SAYFA) {
      const r = await soapCagir(servis(k, "SiparisServis"), ADI, "SelectSiparis", [
        k.uyeKodu,
        siparisFiltresi(bas),
        { BaslangicIndex: i, KayitSayisi: SAYFA, SiralamaDegeri: "ID", SiralamaYonu: "ASC" },
      ]);
      const siparisler = liste<WebSiparis>(r, "WebSiparis");
      yield siparisler.map(ticimaxSiparisi);
      if (siparisler.length < SAYFA) break;
    }
  },
};

function siparisFiltresi(bas: Date) {
  // -1 = filtre yok (verilmeyen tamsayı alanlar 0 olur ve "Onay bekliyor" gibi süzer)
  return {
    EntegrasyonAktarildi: -1,
    IptalEdilmisUrunler: true,
    OdemeDurumu: -1,
    OdemeTipi: -1,
    SiparisDurumu: -1,
    SiparisID: -1,
    SiparisKaynagi: "",
    SiparisTarihiBas: new Date(bas.getTime() + 3 * 3600_000),
    SiparisTarihiSon: new Date(Date.now() + 3 * 3600_000 + 86_400_000),
    StrSiparisDurumu: "",
    TedarikciID: -1,
    UyeID: -1,
  };
}
