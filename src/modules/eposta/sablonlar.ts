/**
 * E-posta şablonları. Firma, eposta_sablonlari tablosunda aynı koda sahip bir
 * şablon tanımlarsa o kullanılır; yoksa buradaki sistem şablonu.
 * Değişkenler: {{degisken}} biçiminde (HTML kaçışlı yerleştirilir).
 */

export type SablonKodu =
  | "magaza_siparisi"
  | "hos_geldin"
  | "sifre_sifirlama"
  | "kullanici_daveti"
  | "fatura"
  | "teklif"
  | "tahsilat_hatirlatma"
  | "kritik_stok"
  | "gunluk_ozet"
  | "odeme_basarisiz"
  | "deneme_bitiyor"
  | "hesap_salt_okunur"
  | "entegrasyon_uyari";

export const SISTEM_SABLONLARI: Record<SablonKodu, { ad: string; konu: string; govde: string; degiskenler: string[] }> = {
  magaza_siparisi: {
    ad: "Mağaza siparişi", konu: "{{firma}} · {{no}} siparişiniz alındı",
    govde: "<p>Merhaba {{ad}},</p><p>{{no}} numaralı siparişiniz alındı. Toplam {{tutar}}. Ödeme yöntemi: {{yontem}}.</p><p><a href=\"{{baglanti}}\">{{islem}}</a></p><p><a href=\"{{takip}}\">Siparişim, iade ve değişim</a></p>",
    degiskenler: ["ad", "no", "tutar", "yontem", "baglanti", "islem", "takip"],
  },
  hos_geldin: {
    ad: "Hoş geldin",
    konu: "{{urun}}'e hoş geldiniz, {{ad}}!",
    govde: `<h1>Hoş geldiniz, {{ad}} 👋</h1>
<p><strong>{{firma}}</strong> hesabınız hazır. 14 günlük ücretsiz deneme süreniz başladı.</p>
<p>Firma adresiniz: <a href="{{adres}}">{{adres}}</a></p>
<p>Sizin için varsayılan depo, KDV oranları (%1, %10, %20) ve birimler oluşturuldu. Hemen ilk ürününüzü ekleyebilirsiniz.</p>
<p><a class="dugme" href="{{adres}}">Panele git</a></p>`,
    degiskenler: ["ad", "firma", "adres", "urun"],
  },
  sifre_sifirlama: {
    ad: "Şifre sıfırlama",
    konu: "Şifre sıfırlama isteği",
    govde: `<h1>Şifrenizi sıfırlayın</h1>
<p>Merhaba {{ad}}, hesabınız için şifre sıfırlama isteği aldık. Bağlantı 1 saat geçerlidir.</p>
<p><a class="dugme" href="{{baglanti}}">Yeni şifre belirle</a></p>
<p class="kucuk">Bu isteği siz yapmadıysanız bu e-postayı yok sayabilirsiniz.</p>`,
    degiskenler: ["ad", "baglanti"],
  },
  kullanici_daveti: {
    ad: "Kullanıcı daveti",
    konu: "{{firma}} sizi {{urun}}'e davet etti",
    govde: `<h1>Davet edildiniz</h1>
<p>{{davet_eden}}, sizi <strong>{{firma}}</strong> firmasına <strong>{{rol}}</strong> rolüyle davet etti.</p>
<p><a class="dugme" href="{{baglanti}}">Daveti kabul et</a></p>
<p class="kucuk">Davet 7 gün geçerlidir.</p>`,
    degiskenler: ["firma", "davet_eden", "rol", "baglanti", "urun"],
  },
  fatura: {
    ad: "Fatura gönderimi",
    konu: "{{firma}} — {{belge_no}} numaralı faturanız",
    govde: `<p>Sayın {{cari}},</p>
<p>{{tarih}} tarihli, <strong>{{belge_no}}</strong> numaralı <strong>{{tutar}}</strong> tutarındaki faturanız ektedir.</p>
<p>Son ödeme tarihi: {{vade}}</p>
<p>Saygılarımızla,<br>{{firma}}</p>`,
    degiskenler: ["firma", "cari", "belge_no", "tarih", "tutar", "vade"],
  },
  teklif: {
    ad: "Teklif gönderimi",
    konu: "{{firma}} — {{belge_no}} numaralı teklifimiz",
    govde: `<p>Sayın {{cari}},</p>
<p>Talebiniz üzerine hazırladığımız <strong>{{belge_no}}</strong> numaralı teklifimiz ektedir. Toplam: <strong>{{tutar}}</strong></p>
<p>Saygılarımızla,<br>{{firma}}</p>`,
    degiskenler: ["firma", "cari", "belge_no", "tutar"],
  },
  tahsilat_hatirlatma: {
    ad: "Tahsilat hatırlatma",
    konu: "Ödeme hatırlatması — {{firma}}",
    govde: `<p>Sayın {{cari}},</p>
<p>Firmamıza ait vadesi geçmiş <strong>{{tutar}}</strong> tutarında bakiyeniz bulunmaktadır (en eski vade: {{vade}}).</p>
<p>{{odeme_satiri}}</p>
<p>Ödemenizi yaptıysanız bu e-postayı dikkate almayınız.</p>
<p>Saygılarımızla,<br>{{firma}}</p>`,
    degiskenler: ["firma", "cari", "tutar", "vade", "odeme_satiri"],
  },
  entegrasyon_uyari: {
    ad: "Entegrasyon uyarısı (site izleme, e-ticaret)",
    konu: "{{baslik}}",
    govde: `<h1>{{baslik}}</h1>
<p>{{mesaj}}</p>
<p><a class="dugme" href="{{baglanti}}">Ayrıntıları aç</a></p>`,
    degiskenler: ["baslik", "mesaj", "baglanti"],
  },
  kritik_stok: {
    ad: "Kritik stok uyarısı",
    konu: "Kritik stok uyarısı: {{urun_adi}}",
    govde: `<h1>Kritik stok</h1>
<p><strong>{{urun_adi}}</strong> ({{stok_kodu}}) stoğu <strong>{{miktar}}</strong> seviyesine düştü. Kritik seviye: {{kritik}}.</p>
<p><a class="dugme" href="{{baglanti}}">Ürünü aç</a></p>`,
    degiskenler: ["urun_adi", "stok_kodu", "miktar", "kritik", "baglanti"],
  },
  gunluk_ozet: {
    ad: "Günlük özet",
    konu: "{{firma}} — {{tarih}} günlük özet",
    govde: `<h1>{{tarih}} özeti</h1>
<table class="tablo"><tr><td>Satış</td><td>{{satis}}</td></tr>
<tr><td>Tahsilat</td><td>{{tahsilat}}</td></tr>
<tr><td>Kasa bakiyesi</td><td>{{kasa}}</td></tr>
<tr><td>Kritik stoklu ürün</td><td>{{kritik_sayisi}}</td></tr></table>`,
    degiskenler: ["firma", "tarih", "satis", "tahsilat", "kasa", "kritik_sayisi"],
  },
  odeme_basarisiz: {
    ad: "Ödeme başarısız",
    konu: "Abonelik ödemeniz alınamadı",
    govde: `<h1>Ödemeniz alınamadı</h1>
<p>{{firma}} aboneliğinizin ödemesi kartınızdan çekilemedi. Hesabınız <strong>{{ek_sure_bitis}}</strong> tarihine kadar normal çalışmaya devam edecek; bu tarihten sonra <strong>salt okunur</strong> moda geçecektir. Verileriniz silinmez.</p>
<p><a class="dugme" href="{{baglanti}}">Kart bilgilerini güncelle</a></p>`,
    degiskenler: ["firma", "ek_sure_bitis", "baglanti"],
  },
  deneme_bitiyor: {
    ad: "Deneme süresi bitiyor",
    konu: "Deneme sürenizin bitmesine {{gun}} gün kaldı",
    govde: `<p>{{firma}} deneme süreniz {{bitis}} tarihinde sona erecek. Kesintisiz kullanım için bir paket seçin.</p>
<p><a class="dugme" href="{{baglanti}}">Paketleri incele</a></p>`,
    degiskenler: ["firma", "gun", "bitis", "baglanti"],
  },
  hesap_salt_okunur: {
    ad: "Hesap salt okunur",
    konu: "Hesabınız salt okunur moda geçti",
    govde: `<p>{{firma}} hesabınızın ödemesi ek süre içinde alınamadığı için hesabınız salt okunur moda geçti. Verilerinizi görüntüleyebilir ve dışa aktarabilirsiniz.</p>
<p><a class="dugme" href="{{baglanti}}">Ödemeyi tamamla</a></p>`,
    degiskenler: ["firma", "baglanti"],
  },
};

export function htmlKacis(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sablonDoldur(metin: string, veri: Record<string, string | number>, kacis = true): string {
  return metin.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k: string) => {
    const v = veri[k];
    if (v === undefined) return "";
    return kacis ? htmlKacis(String(v)) : String(v);
  });
}

/** Ortak e-posta çerçevesi (firmanın tema rengi ve logosu ile) */
export function epostaCercevesi(p: { icerik: string; firmaAdi: string; anaRenk?: string; logoUrl?: string | null }) {
  const renk = /^#[0-9a-f]{6}$/i.test(p.anaRenk ?? "") ? p.anaRenk : "#2563eb";
  const logo = p.logoUrl ? `<img src="${htmlKacis(p.logoUrl)}" alt="" style="max-height:40px">` : `<strong>${htmlKacis(p.firmaAdi)}</strong>`;
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<style>
body{margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#18181b}
.kap{max-width:560px;margin:24px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7}
.ust{padding:20px 28px;border-bottom:3px solid ${renk}}
.ic{padding:28px;line-height:1.6;font-size:15px}
h1{font-size:20px;margin:0 0 12px}
a{color:${renk}}
.dugme{display:inline-block;background:${renk};color:#fff!important;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600}
.kucuk{font-size:12px;color:#71717a}
.tablo td{padding:6px 12px;border-bottom:1px solid #e4e4e7}
.alt{padding:16px 28px;font-size:12px;color:#71717a;background:#fafafa}
</style></head><body><div class="kap"><div class="ust">${logo}</div><div class="ic">${p.icerik}</div>
<div class="alt">${htmlKacis(p.firmaAdi)}</div></div></body></html>`;
}
