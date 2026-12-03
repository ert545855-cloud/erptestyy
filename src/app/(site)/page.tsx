import { asc, eq } from "drizzle-orm";
import { Check, Boxes, Store, Truck } from "lucide-react";
import styles from "@/components/tanitim/tanitim.module.css";
import Link from "next/link";
import { sistemIslemi } from "@/db";
import { paketler } from "@/db/schema";
import { tl } from "@/lib/para";
import { DugmeBaglanti, Kart } from "@/components/ui";

export const dynamic = "force-dynamic";

const OZELLIKLER = [
  { ikon: Store, baslik: "Online mağaza", metin: "ERP kataloğunuzdan ürün seçin, vitrininizi oluşturun ve müşterilerinizden sipariş alın." },
  { ikon: Boxes, baslik: "Stok ve finans", metin: "Depolarınızı, cari hesaplarınızı ve günlük satışlarınızı aynı işletme kaydında takip edin." },
  { ikon: Truck, baslik: "Dropshipping", metin: "Tedarikçiden gönderilecek ürünleri mağazanızdaki diğer siparişlerle birlikte yönetin." },
];

export default async function AnaSayfa() {
  const liste = await sistemIslemi((tx) =>
    tx.select().from(paketler).where(eq(paketler.aktif, true)).orderBy(asc(paketler.sira)),
  ).catch(() => []);

  return (
    <>
      <div className={styles.landing}>
        <section className={styles.hero}>
          <img src="/icons/commerce/studyo.webp" alt="" fetchPriority="high" className={styles.heroImage} />
          <div className={styles.heroCopy}>
            <h1>Mağazanızı açın.<br /><em>İşinizi büyütün.</em></h1>
            <p>Online mağaza, dropshipping ve ERP bir arada. Ürünü vitrinden depoya, siparişi kasaya kadar takip edin.</p>
            <div className={styles.actions}>
              <Link className={styles.mainCta} href="/kayit">Mağazamı oluştur</Link>
              <Link className={styles.altCta} href="#fiyatlar">Paketleri incele</Link>
            </div>
          </div>
        </section>
        <section id="platform" className={styles.platform} aria-labelledby="platform-baslik">
          <h2 id="platform-baslik">Ticaretin her adımı<br /><em>tek panelde.</em></h2>
          <div className={styles.featureGrid}>
            {OZELLIKLER.map(({ikon: Ikon, baslik, metin}) => (
              <article key={baslik}><span className={styles.icon}><Ikon aria-hidden="true" size={22}/></span>
                <h3>{baslik}</h3><p>{metin}</p>
              </article>
            ))}
          </div>
        </section>
      </div>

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
                  Başla
                </DugmeBaglanti>
              </Kart>
            ))}
          </div>
        </div>
      </section>

      <section id="kurulum" className="mx-auto max-w-4xl px-4 py-20 text-center">
        <h2 className="text-3xl font-bold">Kendi sunucunuzda mı çalışsın?</h2>
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
          Bulut hizmetimizin yanında, sistemi firmanıza özel olarak kendi sunucunuza da kuruyoruz: size özel tema,
          roller, modüller ve entegrasyonlarla. Kurulum ve destek ekibimiz tarafından yapılır.
        </p>
        <DugmeBaglanti href="mailto:destek@yigitoperasyon.store" boyut="buyuk" className="mt-6">
          Kurulum talep et
        </DugmeBaglanti>
      </section>
    </>
  );
}
