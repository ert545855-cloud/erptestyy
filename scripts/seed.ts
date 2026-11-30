/**
 * Örnek veri: 1 firma, 50 ürün, 20 cari, birkaç fatura ve tahsilat.
 * Çalıştırma: npm run db:seed   (tsx --conditions=react-server)
 * Giriş: demo@ornek.com / Demo12345 → firma adresi: ornek
 */
import "dotenv/config";
import { eq, sql } from "drizzle-orm";
import { kiraciIslemi, sistemIslemi } from "@/db";
import { firmalar, kasaHesaplari, kategoriler } from "@/db/schema";
import { firmaKur } from "@/modules/kayit/servis";
import { stokHareketiEkle, tanimlar, urunKaydet } from "@/modules/stok/servis";
import { cariKaydet, tahsilatOdemeKaydet } from "@/modules/cari/servis";
import { belgeKaydet, belgeOnayla } from "@/modules/satis/servis";
import { bugunIso, gunEkle } from "@/lib/tarih";

const SLUG = process.env.SEED_SLUG ?? "ornek";

/** 12 haneye EAN-13 kontrol hanesi ekler */
function ean13(on2: string): string {
  const t = on2.split("").map(Number).reduce((a, n, i) => a + n * (i % 2 ? 3 : 1), 0);
  return `${on2}${(10 - (t % 10)) % 10}`;
}

const KATEGORI_URUN: Record<string, [string, number, number][]> = {
  "Kırtasiye": [["A4 Fotokopi Kağıdı 500'lü", 9500, 14900], ["Tükenmez Kalem Mavi", 450, 900], ["Spiralli Defter A4", 3200, 5500], ["Dosya Klasörü", 2800, 4500], ["Zımba Makinesi", 9000, 15900], ["Post-it 76x76", 2100, 3900], ["Kurşun Kalem 12'li", 3600, 6500], ["Silgi", 300, 750], ["Makas", 2500, 4900], ["Yapıştırıcı Stick", 900, 1900]],
  "Temizlik": [["Sıvı Sabun 1 lt", 3500, 6500], ["Çamaşır Suyu 4 lt", 5200, 8900], ["Kağıt Havlu 6'lı", 7800, 12900], ["Bulaşık Deterjanı", 4100, 7400], ["Cam Sil", 3100, 5900], ["Yüzey Temizleyici", 3900, 6900], ["Çöp Poşeti Büyük", 2600, 4900], ["Islak Mendil", 1800, 3500], ["Mikrofiber Bez", 1500, 2900], ["Eldiven 100'lü", 6500, 11900]],
  "Gıda": [["Filtre Kahve 1 kg", 42000, 64900], ["Çay 1 kg", 21000, 32900], ["Şeker 1 kg", 3400, 4900], ["Su 0,5 lt 24'lü", 6000, 9900], ["Bisküvi", 900, 1750], ["Kraker", 1100, 1990], ["Zeytinyağı 1 lt", 28000, 39900], ["Makarna 500 g", 1600, 2600], ["Pirinç 1 kg", 5200, 7900], ["Un 5 kg", 11000, 16900]],
  "Hırdavat": [["Vida Seti 200'lü", 7500, 12900], ["Çekiç", 11000, 18900], ["Tornavida Seti", 14000, 23900], ["Matkap Ucu Seti", 16000, 27900], ["Şerit Metre 5 m", 6500, 10900], ["Silikon Tabancası", 9500, 15900], ["İzole Bant", 900, 1900], ["Pense", 8500, 14900], ["Su Terazisi", 7200, 12900], ["Dübel 100'lü", 2400, 4500]],
  "Elektrik": [["LED Ampul 9W", 3800, 6900], ["Uzatma Kablosu 3'lü", 9500, 16900], ["Priz", 2600, 4900], ["Anahtar", 2400, 4500], ["Kablo 2,5 mm (m)", 900, 1600], ["Sigorta 16A", 4800, 8500], ["Pil AA 4'lü", 3200, 5900], ["El Feneri", 7500, 13900], ["Duy", 900, 1800], ["Kablo Kanalı 2 m", 1900, 3500]],
};

const CARILER: [string, "musteri" | "tedarikci", string | null][] = [
  ["Yıldız Kırtasiye Ltd. Şti.", "musteri", "yildiz@example.com"],
  ["Demir Yapı Market", "musteri", "info@demiryapi.example.com"],
  ["Ege Ofis Malzemeleri", "musteri", null],
  ["Anadolu Temizlik A.Ş.", "musteri", "muhasebe@anadolutemizlik.example.com"],
  ["Karadeniz Gıda", "musteri", null],
  ["Akdeniz Restoran", "musteri", "akdeniz@example.com"],
  ["Marmara Otel", "musteri", "satinalma@marmaraotel.example.com"],
  ["Toros İnşaat", "musteri", null],
  ["Bulut Yazılım", "musteri", "finans@bulut.example.com"],
  ["Kuzey Eczanesi", "musteri", null],
  ["Güney Kafe", "musteri", null],
  ["Ayşe Demir", "musteri", "ayse@example.com"],
  ["Mehmet Kaya", "musteri", null],
  ["Zeynep Öztürk", "musteri", null],
  ["Can Elektrik", "musteri", null],
  ["Doğu Toptan Gıda", "tedarikci", "siparis@dogutoptan.example.com"],
  ["Batı Kağıt Sanayi", "tedarikci", null],
  ["Merkez Hırdavat Toptan", "tedarikci", "satis@merkezhirdavat.example.com"],
  ["Işık Elektrik Dağıtım", "tedarikci", null],
  ["Temiz Kimya San. Tic.", "tedarikci", null],
];

async function main() {
  const mevcut = await sistemIslemi((tx) => tx.select({ id: firmalar.id }).from(firmalar).where(sql`lower(${firmalar.altAlanAdi}) = ${SLUG}`));
  if (mevcut.length) {
    console.log(`"${SLUG}" firması zaten var; atlanıyor.`);
    process.exit(0);
  }

  console.log("Firma kuruluyor…");
  const r = await firmaKur(
    {
      firmaAdi: "Örnek Ticaret Ltd. Şti.",
      altAlanAdi: SLUG,
      adSoyad: "Demo Kullanıcı",
      eposta: "demo@ornek.com",
      telefon: "05321234567",
      sifre: "Demo12345",
      kvkk: true,
      kosullar: true,
    },
    { ip: null },
  );
  // Demo firmada süreyi uzat ve Pro'yu aç (deneme)
  await sistemIslemi((tx) =>
    tx.update(firmalar).set({ vergiNo: "1234567890", vergiDairesi: "Kadıköy", adres: "Moda Cad. No:1 Kadıköy / İstanbul" }).where(eq(firmalar.id, r.firmaId)),
  );

  const k = {
    firma: { id: r.firmaId, ad: "", altAlanAdi: SLUG, durum: "aktif", logoUrl: null },
    kullanici: { id: r.kullaniciId, ad: "Demo Kullanıcı", eposta: "demo@ornek.com", superAdmin: false },
    paket: { kod: "pro", ad: "Pro", moduller: ["stok", "cari", "satis", "kasa", "raporlar", "eklentiler"], kullaniciLimiti: null, urunLimiti: null, depoLimiti: null },
  };

  await kiraciIslemi({ firmaId: r.firmaId, kullaniciId: r.kullaniciId }, async (tx) => {
    const t = await tanimlar(tx);
    const depoId = t.depolar[0]!.id;
    const adet = t.birimler.find((b) => b.kisaltma === "ADET")!.id;
    const kdv = (o: number) => t.kdvOranlari.find((x) => x.oran === o)!.id;

    console.log("50 ürün ekleniyor…");
    const urunIdleri: { id: string; ad: string; fiyat: number; kdv: number }[] = [];
    let n = 0;
    for (const [katAd, liste] of Object.entries(KATEGORI_URUN)) {
      const [kat] = await tx.insert(kategoriler).values({ firmaId: r.firmaId, ad: katAd }).returning({ id: kategoriler.id });
      for (const [ad, alis, satis] of liste) {
        n++;
        const oran = katAd === "Gıda" ? (ad.includes("Su") || ad.includes("Un") ? 1 : 10) : 20;
        const id = await urunKaydet(tx, k, {
          id: null,
          ad,
          stokKodu: `URN-${String(n).padStart(3, "0")}`,
          barkod: ean13(`869${String(100000000 + n * 7919).slice(0, 9)}`),
          kategoriId: kat!.id,
          birimId: adet,
          kdvOraniId: kdv(oran),
          alisFiyati: alis,
          satisFiyati: satis,
          kdvDahil: true,
          kritikStok: String(5 + (n % 4) * 5),
          gorselUrl: null,
          aciklama: null,
        });
        await stokHareketiEkle(tx, k, { urunId: id, depoId, tip: "giris", miktar: String(n % 9 === 0 ? 3 : 20 + (n % 7) * 10), birimMaliyet: alis, aciklama: "Açılış stoğu" });
        urunIdleri.push({ id, ad, fiyat: Math.round((satis * 100) / (100 + oran)), kdv: oran });
      }
    }

    console.log("20 cari ekleniyor…");
    const cariIdleri: string[] = [];
    for (const [i, [unvan, tip, eposta]] of CARILER.entries()) {
      cariIdleri.push(
        await cariKaydet(tx, k, {
          id: null,
          tip,
          kod: null,
          unvan,
          vergiNo: null,
          vergiDairesi: null,
          adres: `${["İstanbul", "Ankara", "İzmir", "Bursa", "Antalya"][i % 5]} merkez`,
          il: ["İstanbul", "Ankara", "İzmir", "Bursa", "Antalya"][i % 5]!,
          ilce: null,
          telefon: `0212${String(5550000 + i)}`,
          eposta,
          riskLimiti: tip === "musteri" ? 5_000_000 : undefined,
          vadeGun: tip === "musteri" ? 30 : 45,
          notlar: null,
        }),
      );
    }

    console.log("Örnek faturalar ve tahsilatlar…");
    const bugun = bugunIso();
    for (let i = 0; i < 12; i++) {
      const tarih = gunEkle(bugun, -i * 9);
      const secilen = [urunIdleri[(i * 3) % 50]!, urunIdleri[(i * 7 + 1) % 50]!];
      const id = await belgeKaydet(tx, k, {
        id: null,
        tur: "fatura",
        yon: "satis",
        cariId: cariIdleri[i % 15]!,
        depoId,
        tarih,
        vadeTarihi: gunEkle(tarih, 30),
        notlar: null,
        kdvDahilFiyat: false,
        satirlar: secilen.map((u, j) => ({ urunId: u.id, aciklama: u.ad, miktar: String(1 + ((i + j) % 4)), birim: "ADET", birimFiyat: u.fiyat, iskontoYuzde: 0, kdvOrani: u.kdv })),
      });
      await belgeOnayla(tx, k, id);
    }
    const [kasa] = await tx.select({ id: kasaHesaplari.id }).from(kasaHesaplari).limit(1);
    for (let i = 0; i < 5; i++) {
      await tahsilatOdemeKaydet(tx, k, {
        cariId: cariIdleri[i]!,
        yon: "tahsilat",
        yontem: i % 2 ? "havale" : "nakit",
        tutar: 50_000 + i * 12_500,
        tarih: gunEkle(bugun, -i * 5),
        kasaHesapId: kasa!.id,
        cekNo: null,
        cekVade: null,
        aciklama: null,
      });
    }
    // Teklif örneği
    await belgeKaydet(tx, k, {
      id: null,
      tur: "teklif",
      yon: "satis",
      cariId: cariIdleri[6]!,
      depoId,
      tarih: bugun,
      vadeTarihi: null,
      notlar: "Teklif 15 gün geçerlidir.",
      kdvDahilFiyat: false,
      satirlar: [{ urunId: urunIdleri[20]!.id, aciklama: urunIdleri[20]!.ad, miktar: "10", birim: "ADET", birimFiyat: urunIdleri[20]!.fiyat, iskontoYuzde: 5, kdvOrani: urunIdleri[20]!.kdv }],
    });
  });

  console.log(`\nTamamlandı. Giriş: demo@ornek.com / Demo12345 (firma: ${SLUG})`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
