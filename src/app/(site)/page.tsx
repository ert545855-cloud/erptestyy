import { asc, eq } from "drizzle-orm";
import { Check, Boxes, Users, Receipt, Wallet, BarChart3, Puzzle, Palette, ShieldCheck, Smartphone } from "lucide-react";
import { sistemIslemi } from "@/db";
import { paketler } from "@/db/schema";
import { tl } from "@/lib/para";
import { DugmeBaglanti, Kart } from "@/components/ui";

export const dynamic = "force-dynamic";

const OZELLIKLER = [
  { ikon: Boxes, baslik: "Ürün ve stok", metin: "Çoklu depo, transfer, sayım, fire. Telefon kamerasıyla barkod okuma, etiket yazdırma, Excel'den toplu aktarım." },
  { ikon: Users, baslik: "Cari hesaplar", metin: "Müşteri ve tedarikçi kartları, risk limiti, tahsilat/ödeme, yaşlandırma raporu." },
  { ikon: Receipt, baslik: "Satış ve satın alma", metin: "Teklif → sipariş → irsaliye → fatura akışı, PDF çıktı ve hızlı satış (POS) ekranı." },
  { ikon: Wallet, baslik: "Kasa ve banka", metin: "Kasa, banka ve POS hesapları, virman, gün sonu raporu." },
  { ikon: BarChart3, baslik: "Raporlar", metin: "Günlük satış, aylık ciro, stok değeri, kâr-zarar. Tüm listeler Excel ve PDF." },
  { ikon: Puzzle, baslik: "Eklentiler", metin: "E-posta, bildirim, kritik stok uyarısı, tahsilat hatırlatma, webhook entegrasyonu." },
  { ikon: Palette, baslik: "Size özel tema", metin: "Kendi renginiz, logonuz, yazı tipiniz; açık ve koyu mod." },
  { ikon: ShieldCheck, baslik: "Güvenlik ve KVKK", metin: "Veritabanı seviyesinde firma izolasyonu, denetim kaydı, günlük yedek, veri dışa aktarma." },
  { ikon: Smartphone, baslik: "Her cihazda", metin: "Masaüstü, tablet ve telefonda çalışır; uygulama gibi ana ekrana eklenir." },
];

export default async function AnaSayfa() {
  const liste = await sistemIslemi((tx) =>
    tx.select().from(paketler).where(eq(paketler.aktif, true)).orderBy(asc(paketler.sira)),
  ).catch(() => []);

  return (
    <>
      <section className="mx-auto max-w-6xl px-4 py-20 text-center">
        <p className="mb-3 inline-block rounded-full border px-3 py-1 text-xs text-muted-foreground">
          14 gün ücretsiz · Kredi kartı gerekmez
        </p>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
          İşletmenizin stoğu, carisi ve satışı <span className="text-primary">tek ekranda</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
          Küçük üretici, toptancı, perakende ve atölyeler için bulut tabanlı ERP. Kurulum yok; kayıt olun, kendi
          adresinizle hemen kullanmaya başlayın.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <DugmeBaglanti href="/kayit" boyut="buyuk">
            Ücretsiz başla
          </DugmeBaglanti>
          <DugmeBaglanti href="#acik-kaynak" boyut="buyuk" tur="cerceve">
            Kendi sunucuna kur
          </DugmeBaglanti>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-20 sm:grid-cols-2 lg:grid-cols-3">
        {OZELLIKLER.map((o) => (
          <Kart key={o.baslik} className="p-6">
            <o.ikon className="mb-3 h-6 w-6 text-primary" />
            <h3 className="font-semibold">{o.baslik}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{o.metin}</p>
          </Kart>
        ))}
      </section>

      <section id="fiyatlar" className="border-t bg-muted/30 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-3xl font-bold">Paketler</h2>
          <p className="mt-2 text-center text-muted-foreground">Yıllık ödemede 2 ay bizden. Fiyatlara KDV dahil değildir.</p>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {liste.map((p) => (
              <Kart key={p.id} className={p.kod === "pro" ? "border-primary p-6 shadow-md" : "p-6"}>
                <h3 className="text-lg font-semibold">{p.ad}</h3>
                <p className="text-sm text-muted-foreground">{p.aciklama}</p>
                <p className="mt-4 text-3xl font-bold">
                  {tl(p.aylikFiyatKurus)}
                  <span className="text-base font-normal text-muted-foreground"> /ay</span>
                </p>
                <ul className="mt-4 space-y-2 text-sm">
                  {p.ozellikler.map((o) => (
                    <li key={o} className="flex gap-2">
                      <Check className="h-4 w-4 text-success" /> {o}
                    </li>
                  ))}
                </ul>
                <DugmeBaglanti href="/kayit" className="mt-6 w-full" tur={p.kod === "pro" ? "ana" : "cerceve"}>
                  Denemeye başla
                </DugmeBaglanti>
              </Kart>
            ))}
          </div>
        </div>
      </section>

      <section id="acik-kaynak" className="mx-auto max-w-4xl px-4 py-20">
        <h2 className="text-3xl font-bold">Açık kaynak: kendi sisteminizi kurun</h2>
        <p className="mt-3 text-muted-foreground">
          Kaynak kodu AGPL-3.0 lisansıyla açıktır. Dilerseniz bulut hizmetimizi kullanın, dilerseniz Docker ile tek
          komutla kendi sunucunuza kurun ve ihtiyacınıza göre değiştirin:
        </p>
        <ul className="mt-4 space-y-2 text-sm">
          <li className="flex gap-2"><Check className="h-4 w-4 text-success" /> <b>Tek firma modu</b> — yalnızca kendi şirketiniz için (TENANT_MODE=single)</li>
          <li className="flex gap-2"><Check className="h-4 w-4 text-success" /> <b>Eklenti API'si</b> — kendi modülünüzü/entegrasyonunuzu yazın</li>
          <li className="flex gap-2"><Check className="h-4 w-4 text-success" /> <b>Özel roller ve tema</b> — menüden, renkten yazı tipine</li>
          <li className="flex gap-2"><Check className="h-4 w-4 text-success" /> <b>Supabase veya kendi PostgreSQL'iniz</b></li>
        </ul>
        <pre className="mt-6 overflow-x-auto rounded-lg bg-muted p-4 text-sm">
{`git clone https://github.com/ert545855-cloud/erptestyy
cd erptestyy && cp .env.example .env
docker compose up -d`}
        </pre>
      </section>
    </>
  );
}
