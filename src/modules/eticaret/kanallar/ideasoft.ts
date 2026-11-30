import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { bekle, jsonIstek, KanalHatasi, sayi, tlKurus, type Kanal, type Kimlik, type OrtakSiparis, type UrunAdayi } from "../kanal";

/**
 * İdeasoft Admin API (https://ideasoft.dev). OAuth2 authorization_code: mağaza panelinde Entegrasyonlar → API'de
 * oluşturulan istemcinin client_id / client_secret'ı ile mağaza sahibi bir kez yetki verir. Erişim belirteci
 * 24 saat, yenileme belirteci 2 ay geçerlidir ve her yenilemede değişir: kimlik nesnesine yazılır, çekirdek
 * değişen kimliği şifreli olarak saklar.
 */
const kok = (k: Kimlik) => `https://${k.magaza}.myideasoft.com`;
export const ideasoftDonusAdresi = () => `${env().APP_URL.replace(/\/$/, "")}/api/eticaret/ideasoft/donus`;

export function ideasoftYetkiAdresi(k: Kimlik, durum: string) {
  const u = new URL(`${kok(k)}/panel/auth`);
  u.searchParams.set("client_id", k.clientId!);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("state", durum);
  u.searchParams.set("redirect_uri", ideasoftDonusAdresi());
  return u.toString();
}

type Belirtec = { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };

async function belirtecIste(k: Kimlik, govde: Record<string, string>): Promise<void> {
  let r: Response;
  try {
    r = await fetch(`${kok(k)}/oauth/v2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ client_id: k.clientId!, client_secret: k.clientSecret!, ...govde }).toString(),
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new KanalHatasi("İdeasoft yetki sunucusuna bağlanılamadı.");
  }
  const v = (await r.json().catch(() => ({}))) as Belirtec;
  if (!r.ok || !v.access_token) {
    if (v.error === "invalid_grant") throw new KanalHatasi("İdeasoft yetkisi geçersiz ya da süresi dolmuş; E-ticaret → İdeasoft sayfasından yeniden yetki verin.", 401);
    if (v.error === "invalid_client") throw new KanalHatasi("İdeasoft Client ID ya da Client Secret hatalı.", 401);
    throw new KanalHatasi(`İdeasoft belirteç vermedi (${v.error_description ?? v.error ?? r.status}).`);
  }
  k.erisim = v.access_token;
  if (v.refresh_token) k.yenileme = v.refresh_token;
  k.bitis = String(Date.now() + (v.expires_in ?? 86_400) * 1000);
}

/** Yetki kodunu belirtece çevirir (dönüş adresinde) */
export const ideasoftKodDegistir = (k: Kimlik, kod: string) => belirtecIste(k, { grant_type: "authorization_code", code: kod, redirect_uri: ideasoftDonusAdresi() });

async function erisim(k: Kimlik): Promise<string> {
  if (!k.yenileme && !k.erisim) throw new KanalHatasi("İdeasoft'a henüz yetki verilmedi: E-ticaret → İdeasoft sayfasında \"İdeasoft'ta yetki ver\"e basın.", 401);
  // Süresi bitmeden 1 saat önce yenile (yenileme belirteci de böylece hep taze kalır)
  if (!k.erisim || Number(k.bitis ?? 0) < Date.now() + 3600_000) await belirtecIste(k, { grant_type: "refresh_token", refresh_token: k.yenileme! });
  return k.erisim!;
}

async function api<T>(k: Kimlik, yontem: string, yol: string, govde?: unknown): Promise<{ veri: T; basliklar: Headers }> {
  for (let deneme = 0; ; deneme++) {
    try {
      return await jsonIstek<T>("İdeasoft", `${kok(k)}/admin-api${yol}`, { method: yontem, govde, headers: { Authorization: `Bearer ${await erisim(k)}` } });
    } catch (e) {
      const durum = (e as KanalHatasi).durum;
      if (durum === 401 && deneme === 0 && k.yenileme) {
        k.bitis = "0";
        continue;
      }
      if (durum === 429 && deneme < 3) {
        await bekle(2000 * (deneme + 1));
        continue;
      }
      throw e;
    }
  }
}

type IsUrun = {
  id: number;
  name: string;
  fullName?: string;
  sku?: string;
  barcode?: string | null;
  stockAmount?: number;
  price1?: number;
  tax?: number;
  taxIncluded?: number | boolean;
  status?: number;
  images?: { originalUrl?: string; thumbUrl?: string; filename?: string; directoryName?: string; extension?: string }[];
  parent?: { id: number } | null;
  hasOption?: number | boolean;
};
type IsAdres = { firstname?: string; surname?: string; location?: string; subLocation?: string; address?: string; phoneNumber?: string; mobilePhoneNumber?: string; zipCode?: string; taxNo?: string; taxOffice?: string; invoiceType?: string; companyName?: string };
type IsSatir = { productName: string; productSku?: string; productBarcode?: string | null; productPrice: number; productQuantity: number; productTax: number; productDiscount?: number; productMoneyOrderDiscount?: number; discount?: number; product?: { id: number } | null };
type IsSiparis = {
  id: number;
  transactionId?: string;
  customerFirstname?: string;
  customerSurname?: string;
  customerEmail?: string;
  customerPhone?: string;
  status?: string;
  paymentStatus?: string;
  finalAmount?: number;
  shippingAmount?: number;
  createdAt?: string;
  updatedAt?: string;
  orderItems?: IsSatir[];
  shippingAddress?: IsAdres | null;
  billingAddress?: IsAdres | null;
};

const IPTAL = new Set(["deleted", "cancelled", "refunded", "returned"]);
const ALINIR = new Set(["approved", "fulfilled", "delivered", "being_prepared", "shipped"]);
const tarih = (v?: string) => {
  if (!v) return new Date();
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v.replace(" ", "T")}+03:00`);
  return Number.isNaN(d.getTime()) ? new Date() : d;
};
const tamAd = (a?: IsAdres | null) => [a?.firstname, a?.surname].filter(Boolean).join(" ").trim();

export function ideasoftSiparisi(s: IsSiparis, satirlar: IsSatir[], teslim: IsAdres | null, fatura: IsAdres | null): OrtakSiparis {
  const durum = s.status ?? "";
  const odendi = s.paymentStatus === "success";
  const ad = [s.customerFirstname, s.customerSurname].filter(Boolean).join(" ").trim();
  const kurumsal = fatura?.invoiceType === "corporate" || !!fatura?.companyName;
  return {
    uzakId: String(s.id),
    no: s.transactionId || String(s.id),
    durum,
    alinir: !IPTAL.has(durum) && (ALINIR.has(durum) || (odendi && durum !== "waiting_for_payment")),
    tarih: tarih(s.createdAt),
    guncelleme: tarih(s.updatedAt ?? s.createdAt),
    toplamTl: sayi(s.finalAmount),
    vergiDahil: true,
    musteri: {
      ad: (kurumsal && fatura?.companyName) || tamAd(fatura) || ad,
      firma: fatura?.companyName ?? null,
      eposta: s.customerEmail ?? null,
      telefon: fatura?.mobilePhoneNumber || s.customerPhone || teslim?.mobilePhoneNumber || null,
      adres: fatura?.address ?? teslim?.address ?? null,
      il: fatura?.location ?? teslim?.location ?? null,
      ilce: fatura?.subLocation ?? teslim?.subLocation ?? null,
      vergiNo: fatura?.taxNo ?? null,
      vergiDairesi: fatura?.taxOffice ?? null,
    },
    teslimat: teslim?.address
      ? { ad: tamAd(teslim) || ad, telefon: teslim.mobilePhoneNumber || teslim.phoneNumber || s.customerPhone || null, adres: teslim.address, il: teslim.location ?? null, ilce: teslim.subLocation ?? null, postaKodu: teslim.zipCode ?? null }
      : null,
    satirlar: satirlar.map((x) => {
      // productPrice: KDV hariç birim fiyat; indirimler birim başınadır
      const net = Math.max(0, sayi(x.productPrice) - sayi(x.productDiscount) - sayi(x.productMoneyOrderDiscount)) * sayi(x.productQuantity) - sayi(x.discount);
      const oran = sayi(x.productTax);
      const kdv = (Math.max(0, net) * oran) / 100;
      return {
        uzakUrunId: String(x.product?.id ?? ""),
        uzakVaryasyonId: "",
        sku: x.productSku ?? null,
        barkod: x.productBarcode ?? null,
        ad: x.productName,
        miktar: sayi(x.productQuantity),
        toplamTl: Math.round((Math.max(0, net) + kdv) * 100) / 100,
        vergiTl: Math.round(kdv * 100) / 100,
        kdvOrani: oran,
      };
    }),
    ekSatirlar: sayi(s.shippingAmount) > 0 ? [{ ad: "Kargo", toplamTl: sayi(s.shippingAmount) }] : [],
  };
}

const resimAdresi = (k: Kimlik, u: IsUrun) => {
  const r = u.images?.[0];
  if (!r) return null;
  if (r.originalUrl) return r.originalUrl.startsWith("//") ? `https:${r.originalUrl}` : r.originalUrl;
  if (r.directoryName && r.filename) return `${kok(k)}/myassets/products/${r.directoryName}/${r.filename}.${r.extension ?? "jpg"}`;
  return null;
};

export const ideasoftKanali: Kanal = {
  platform: "ideasoft",
  ad: "İdeasoft",
  aciklama: "İdeasoft e-ticaret siteniz: ürün ve varyantlar, stok ve fiyat, onaylı/ödenmiş siparişler.",
  yardim: [
    "İdeasoft yönetim panelinde Entegrasyonlar → API → Ekle'ye girin.",
    `Yönlendirme adresi (Redirect URL) olarak şunu yazın: ${"{DONUS}"}`,
    "Ürün ve sipariş okuma/yazma izinlerini verin; oluşan Client ID ve Client Secret'ı buraya girip kaydedin.",
    "Kaydettikten sonra \"İdeasoft'ta yetki ver\"e basıp mağaza yöneticisi olarak onaylayın.",
  ],
  kimlikAlanlari: [
    { ad: "magaza", etiket: "Mağaza alt alan adı", tip: "metin", acik: true, ipucu: "magazam (magazam.myideasoft.com)" },
    { ad: "clientId", etiket: "Client ID", tip: "metin", acik: true },
    { ad: "clientSecret", etiket: "Client Secret", tip: "gizli" },
  ],
  kimlikSemasi: z.object({
    magaza: z
      .string()
      .trim()
      .toLowerCase()
      .transform((v) => v.replace(/^https?:\/\//, "").replace(/\.myideasoft\.com.*$/, "").replace(/\/.*$/, ""))
      .pipe(z.string().regex(/^[a-z0-9][a-z0-9-]{1,60}$/, "Mağaza alt alan adı geçersiz (ör. magazam).")),
    clientId: z.string().trim().min(6, "Client ID girin.").max(200),
    clientSecret: z.string().trim().min(6, "Client Secret girin.").max(200),
  }),
  kimlikBirlestir(yeni, eski) {
    // Aynı mağaza ve istemci için alınmış belirteçler korunur
    if (eski.magaza === yeni.magaza && eski.clientId === yeni.clientId && eski.yenileme) return { ...yeni, erisim: eski.erisim ?? "", yenileme: eski.yenileme, bitis: eski.bitis ?? "0" };
    return yeni;
  },
  fiyatGonderir: true,
  siteAdresi: (k) => kok(k),

  async baglantiTesti(k) {
    if (!k.yenileme) return { bilgi: "kaydedildi; şimdi \"İdeasoft'ta yetki ver\"e basın" };
    const { basliklar } = await api<IsUrun[]>(k, "GET", "/products?limit=1");
    const toplam = basliklar.get("total_count") ?? basliklar.get("x-total-count");
    return { bilgi: `${k.magaza}.myideasoft.com yetkili${toplam ? ` · ${toplam} ürün` : ""}` };
  },

  async *urunSayfalari(k) {
    for (let sayfa = 1; sayfa <= 500; sayfa++) {
      const { veri } = await api<IsUrun[]>(k, "GET", `/products?limit=100&page=${sayfa}&sort=id`);
      const adaylar: UrunAdayi[] = veri
        .filter((u) => !(u.hasOption === true || u.hasOption === 1) || u.parent)
        .map((u) => {
          const dahil = u.taxIncluded === true || u.taxIncluded === 1;
          const oran = sayi(u.tax);
          const fiyat = sayi(u.price1);
          return {
            uzakUrunId: String(u.id),
            uzakVaryasyonId: "",
            sku: u.sku ?? "",
            barkod: u.barcode ?? null,
            ad: u.fullName || u.name,
            fiyatKurus: tlKurus(dahil ? fiyat : fiyat * (1 + oran / 100)),
            stok: u.stockAmount != null ? Math.floor(sayi(u.stockAmount)) : null,
            kdvOrani: oran || null,
            gorsel: resimAdresi(k, u),
            uzakEk: JSON.stringify({ kd: dahil, kdv: oran }),
          };
        });
      yield adaylar;
      if (veri.length < 100) break;
    }
  },

  async stokFiyatGonder(k, _a, degisimler) {
    for (const d of degisimler) {
      const govde: Record<string, unknown> = { id: Number(d.uzakUrunId) };
      if (d.stok !== undefined) govde.stockAmount = d.stok;
      if (d.fiyatKurus !== undefined) {
        let ek: { kd?: boolean; kdv?: number } = {};
        try {
          ek = d.uzakEk ? (JSON.parse(d.uzakEk) as typeof ek) : {};
        } catch {
          /* eski kayıt */
        }
        const tl = d.fiyatKurus / 100;
        govde.price1 = ek.kd === false ? Math.round((tl / (1 + (ek.kdv ?? 20) / 100)) * 100) / 100 : tl;
      }
      await api(k, "PUT", `/products/${encodeURIComponent(d.uzakUrunId)}`, govde);
      await bekle(150);
    }
  },

  async *siparisSayfalari(k, _a, baslangic) {
    const gun = new Date(baslangic.getTime() + 3 * 3600_000 - 86_400_000).toISOString().slice(0, 10);
    for (let sayfa = 1; sayfa <= 50; sayfa++) {
      const { veri } = await api<IsSiparis[]>(k, "GET", `/orders?limit=50&page=${sayfa}&sort=id&startUpdatedAt=${gun}`);
      const sonuc: OrtakSiparis[] = [];
      for (const s of veri) {
        const satirlar = s.orderItems?.length ? s.orderItems : (await api<IsSatir[]>(k, "GET", `/order_items?order=${s.id}&limit=100`)).veri;
        const teslim = s.shippingAddress?.address ? s.shippingAddress : ((await api<IsAdres[]>(k, "GET", `/shipping_addresses?order=${s.id}&limit=1`)).veri[0] ?? null);
        const fatura = s.billingAddress && "address" in s.billingAddress ? s.billingAddress : null;
        sonuc.push(ideasoftSiparisi(s, satirlar, teslim, fatura));
      }
      yield sonuc;
      if (veri.length < 50) break;
    }
  },
};
