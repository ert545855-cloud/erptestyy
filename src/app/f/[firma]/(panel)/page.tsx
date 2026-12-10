import Image from "next/image";
import Link from "next/link";
import { Store, PackagePlus, ShoppingBag, ScanLine, AlarmClock, ArrowDownLeft, ArrowUpRight, CalendarClock, Landmark, PackageX, ReceiptText, TrendingUp, UserCheck, Wrench } from "lucide-react";
import { kiraciGetir, kiraciOku, izinVar } from "@/modules/kiraci/baglam";
import { anaSayfaOzeti } from "@/modules/raporlar/servis";
import { arizaListesi, arizaOzeti } from "@/modules/ariza/servis";
import { OncelikRozet, SlaYazisi } from "./ariza/ortak";
import { CiroGrafigi } from "@/components/ciro-grafigi";
import { CamSekmeler, type Sekme } from "@/components/cam-sekmeler";
import {
  DugmeBaglanti,
  Istatistik,
  Kart,
  KartAciklama,
  KartAdi,
  KartBaslik,
  KartIcerik,
  Rozet,
} from "@/components/ui";
import { tl, miktarYazi } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";

export const metadata = { title: "Ana sayfa" };

const TUR_ADI = { teklif: "Teklif", siparis: "Sipariş", irsaliye: "İrsaliye", fatura: "Fatura" } as const;
const DURUM = {
  taslak: { ad: "Taslak", tur: "gri" },
  onaylandi: { ad: "Onaylı", tur: "basari" },
  donusturuldu: { ad: "Dönüştürüldü", tur: "varsayilan" },
  iptal: { ad: "İptal", tur: "tehlike" },
} as const;

function BosDurum({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}

export default async function AnaSayfa({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  const raporGorur = izinVar(k, "raporlar");
  const arizaGorur = izinVar(k, "ariza");
  const [o, ao, acikArizalar] = await kiraciOku(k, (tx) =>
    Promise.all([
      anaSayfaOzeti(tx),
      arizaGorur ? arizaOzeti(tx, k.kullanici.id) : null,
      arizaGorur ? arizaListesi(tx, k.kullanici.id, { sayfa: 1 }).then((l) => l.satirlar.slice(0, 8)) : [],
    ]),
  );
  const t = k.taban;

  const gecenAy = o.aylikCiro.at(-2)?.ciro ?? 0;
  const degisim = gecenAy > 0 ? Math.round(((o.buAyCiroKurus - gecenAy) / gecenAy) * 100) : null;
  const fark = o.buAyCiroKurus - o.buAyAlisKurus;
  const ozetEnBuyuk = Math.max(1, o.buAyCiroKurus, o.buAyAlisKurus, Math.abs(fark));

  // Alt bölüm sekmeleri: kullanıcının görebildiği modüllere göre
  const sekmeler: Sekme[] = [];
  const icerikler: Record<string, React.ReactNode> = {};
  if (arizaGorur) {
    sekmeler.push({ anahtar: "ariza", etiket: "Açık arızalar" });
    icerikler.ariza =
      acikArizalar.length === 0 ? (
        <BosDurum>Açık arıza ya da bakım iş emri yok.</BosDurum>
      ) : (
        <ul className="divide-y">
          {acikArizalar.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
              <Link href={`${t}/ariza/${a.id}`} className="min-w-0">
                <span className="block truncate text-sm font-medium hover:underline">{a.baslik}</span>
                <span className="block text-xs text-muted-foreground">{a.no}{a.konum ? ` · ${a.konum}` : ""}{a.atanan ? ` · ${a.atanan}` : " · atanmadı"}</span>
              </Link>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <OncelikRozet o={a.oncelik} />
                <SlaYazisi hedef={a.slaHedefAt} durum={a.durum} />
              </span>
            </li>
          ))}
        </ul>
      );
  }
  if (izinVar(k, "satis")) {
    sekmeler.push({ anahtar: "belgeler", etiket: "Son belgeler" });
    icerikler.belgeler =
      o.sonBelgeler.length === 0 ? (
        <BosDurum>Henüz belge yok. İlk satışınızı Hızlı satış ekranından yapabilirsiniz.</BosDurum>
      ) : (
        <ul className="divide-y">
          {o.sonBelgeler.map((b) => {
            const Ikon = b.yon === "satis" ? ArrowUpRight : ArrowDownLeft;
            const d = DURUM[b.durum];
            return (
              <li key={b.id}>
                <Link href={`${t}/belgeler/${b.id}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-accent">
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border ${b.yon === "satis" ? "bg-success/10 text-success" : "bg-primary/10 text-primary"}`}
                  >
                    <Ikon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{b.cari ?? "Perakende müşteri"}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {b.yon === "satis" ? "Satış" : "Alış"} {TUR_ADI[b.tur].toLocaleLowerCase("tr-TR")} · {b.belgeNo} · {tarihYazi(b.tarih)}
                    </span>
                  </span>
                  <Rozet tur={d.tur} className="hidden sm:inline-flex">
                    {d.ad}
                  </Rozet>
                  <span className="w-28 text-right text-sm font-semibold tabular-nums">{tl(b.tutar)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      );
  }
  if (izinVar(k, "stok")) {
    sekmeler.push({ anahtar: "stok", etiket: "Kritik stok", sayi: o.kritikStoklar.length });
    icerikler.stok =
      o.kritikStoklar.length === 0 ? (
        <BosDurum>Kritik seviyenin altında ürün yok.</BosDurum>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {o.kritikStoklar.map((u) => {
            const oran = Math.max(0, Math.min(100, (Number(u.stok) / Math.max(1, Number(u.kritik))) * 100));
            return (
              <li key={u.id}>
                <Link href={`${t}/urunler/${u.id}`} className="flex items-center gap-3 rounded-xl border bg-background/20 p-3 transition hover:bg-accent">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border bg-destructive/10 text-destructive">
                    <PackageX className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2 text-sm">
                      <span className="truncate font-medium">{u.ad}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {miktarYazi(u.stok)} / {miktarYazi(u.kritik)}
                      </span>
                    </span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-destructive" style={{ width: `${oran}%` }} />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      );
  }
  if (izinVar(k, "cari")) {
    sekmeler.push({ anahtar: "alacak", etiket: "Vadesi geçen", sayi: o.vadesiGecenler.length });
    icerikler.alacak =
      o.vadesiGecenler.length === 0 ? (
        <BosDurum>Vadesi geçmiş alacak yok.</BosDurum>
      ) : (
        <ul className="divide-y">
          {o.vadesiGecenler.map((c) => (
            <li key={c.cariId}>
              <Link href={`${t}/cariler/${c.cariId}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-accent">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border bg-warning/10 text-sm font-semibold text-warning">
                  {c.unvan.charAt(0).toLocaleUpperCase("tr-TR")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{c.unvan}</span>
                  {c.enEskiVade && <span className="block text-xs text-muted-foreground">En eski vade {tarihYazi(c.enEskiVade)}</span>}
                </span>
                <span className="text-sm font-semibold tabular-nums text-destructive">{tl(c.gecmis)}</span>
              </Link>
            </li>
          ))}
        </ul>
      );
  }

  return (
    <>
      <header className="mb-5 overflow-hidden rounded-3xl border bg-card md:grid md:grid-cols-[1fr_14rem]">
        <div className="min-w-0 space-y-3 p-5 sm:p-8">
          <p className="text-sm font-medium text-muted-foreground">{k.firma.ad} · {tarihYazi(new Date())}</p>
          <h1 className="baslik text-3xl font-bold tracking-tight sm:text-4xl">İşletme özeti</h1>
          <div className="flex flex-wrap gap-2 yazdirma-gizle">
            {izinVar(k,"satis") && <DugmeBaglanti href={t+"/siparis-masasi"} className="gap-2 bg-[#dffa20] text-slate-950 hover:bg-[#eaff74]"><ShoppingBag size={16}/>Sipariş masası</DugmeBaglanti>}
            {izinVar(k,"satis") && <DugmeBaglanti tur="cerceve" href={t+"/magaza"}><Store size={16}/> Mağazamı yönet</DugmeBaglanti>}
          </div>
        </div>
        <div className="relative hidden overflow-hidden md:block">
          <Image unoptimized src="/ticaret/katalog.webp" alt="" fill sizes="224px" className="object-cover" />
        </div>
      </header>
      <div className="mb-5 flex flex-wrap gap-2 yazdirma-gizle">
        {!k.saltOkunur && izinVar(k,"stok","olustur") && <DugmeBaglanti tur="cerceve" href={t+"/urunler/yeni"}><PackagePlus size={16}/> Ürün ekle</DugmeBaglanti>}
        {!k.saltOkunur && izinVar(k,"satis","olustur") && izinVar(k,"stok") && <DugmeBaglanti tur="cerceve" href={t+"/pos"}><ScanLine size={16}/> Hızlı satış</DugmeBaglanti>}
        {!k.saltOkunur && izinVar(k,"ariza","olustur") && <DugmeBaglanti tur="cerceve" href={t+"/ariza/yeni"}><Wrench size={16}/> Yeni arıza kaydı</DugmeBaglanti>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {izinVar(k, "satis") && (
          <Istatistik
            ikon={ReceiptText}
            etiket="Bugünkü satış"
            deger={tl(o.gunlukSatisKurus)}
            alt={`${o.gunlukSatisAdedi} fatura`}
            href={`${t}/belgeler/satis`}
          />
        )}
        {raporGorur && izinVar(k, "satis") && (
          <Istatistik ikon={TrendingUp} etiket="Bu ay ciro (KDV hariç)" deger={tl(o.buAyCiroKurus)} alt="Onaylı satış faturaları" href={`${t}/raporlar`} />
        )}
        {izinVar(k, "cari") && (
          <Istatistik
            ikon={AlarmClock}
            etiket="Vadesi geçen alacak"
            deger={tl(o.vadesiGecenToplamKurus)}
            alt={`${o.vadesiGecenler.length} cari`}
            href={`${t}/cariler/yaslandirma`}
          />
        )}
        {izinVar(k, "kasa") && (
          <Istatistik ikon={Landmark} etiket="Kasa + banka toplamı" deger={tl(o.kasaToplamKurus)} alt="Tüm kasa ve banka hesapları" href={`${t}/kasa`} />
        )}
      </div>

      {ao && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Istatistik ikon={Wrench} etiket="Açık arıza / iş emri" deger={String(ao.acik)} alt={`${ao.atanmamis} atanmamış`} href={`${t}/ariza`} />
          <Istatistik ikon={AlarmClock} etiket="Süresi aşılan" deger={String(ao.slaAsan)} alt="Hedef çözüm süresi geçti" href={`${t}/ariza`} />
          <Istatistik ikon={UserCheck} etiket="Bana atanan" deger={String(ao.bana)} href={`${t}/ariza?atanan=ben`} />
          <Istatistik ikon={CalendarClock} etiket="Bugünkü bakım" deger={String(ao.bugunBakim)} alt={`Bu ay ${ao.buAyCozulen} kayıt çözüldü`} href={`${t}/ariza?tur=bakim`} />
        </div>
      )}

      {raporGorur && izinVar(k, "satis") && (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Kart className="lg:col-span-2">
            <KartBaslik className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <KartAdi>Aylık ciro</KartAdi>
                <KartAciklama>Son 12 ay, onaylı satış faturaları (KDV hariç)</KartAciklama>
              </div>
              <div className="text-right">
                <p className="text-xl font-semibold tabular-nums">{tl(o.buAyCiroKurus)}</p>
                {degisim !== null && (
                  <Rozet tur={degisim >= 0 ? "basari" : "tehlike"}>
                    {degisim >= 0 ? "▲" : "▼"} %{Math.abs(degisim)} geçen aya göre
                  </Rozet>
                )}
              </div>
            </KartBaslik>
            <KartIcerik>
              <CiroGrafigi veri={o.aylikCiro} />
            </KartIcerik>
          </Kart>

          <Kart>
            <KartBaslik>
              <KartAdi>Bu ay</KartAdi>
              <KartAciklama>Satış ve alış faturaları (KDV hariç)</KartAciklama>
            </KartBaslik>
            <KartIcerik className="space-y-5">
              {[
                { ad: "Satış", deger: o.buAyCiroKurus, renk: "bg-success" },
                { ad: "Alış", deger: o.buAyAlisKurus, renk: "bg-primary" },
              ].map((s) => (
                <div key={s.ad}>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{s.ad}</span>
                    <span className="font-medium tabular-nums">{tl(s.deger)}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full ${s.renk}`} style={{ width: `${(s.deger / ozetEnBuyuk) * 100}%` }} />
                  </div>
                </div>
              ))}
              <div className="rounded-2xl border bg-background/20 p-4">
                <p className="text-xs text-muted-foreground">Fark (satış − alış)</p>
                <p className={`mt-1 text-2xl font-semibold tabular-nums ${fark >= 0 ? "text-success" : "text-destructive"}`}>{tl(fark)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Ayrıntılı kâr-zarar için{" "}
                  <Link href={`${t}/raporlar`} className="text-primary underline-offset-2 hover:underline">
                    Raporlar
                  </Link>
                  .
                </p>
              </div>
            </KartIcerik>
          </Kart>
        </div>
      )}

      {sekmeler.length > 0 && (
        <Kart className="mt-6">
          <KartIcerik className="pt-5">
            <CamSekmeler sekmeler={sekmeler} icerikler={icerikler} />
          </KartIcerik>
        </Kart>
      )}
    </>
  );
}
