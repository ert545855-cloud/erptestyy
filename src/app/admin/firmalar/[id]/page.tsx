import { notFound } from "next/navigation";
import { firmaDetayi } from "@/modules/admin/servis";
import { Kart, KartAdi, KartBaslik, KartIcerik, Rozet } from "@/components/ui";
import { tarihSaatYazi, tarihYazi } from "@/lib/tarih";
import { AdminFirmaIslemleri } from "./islemler";

export const dynamic = "force-dynamic";

export default async function FirmaDetay({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await firmaDetayi(id);
  if (!d) notFound();
  return (
    <>
      <h1 className="text-2xl font-semibold">{d.firma.ad}</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        {d.firma.altAlanAdi} · {d.firma.eposta} · kayıt {tarihYazi(d.firma.createdAt)} · <Rozet tur={d.firma.durum === "aktif" ? "basari" : "tehlike"}>{d.firma.durum}</Rozet>
        {d.firma.kapatmaTalebiAt && <Rozet tur="uyari" className="ml-2">Kapatma talebi: {tarihYazi(d.firma.kapatmaTalebiAt)}</Rozet>}
      </p>
      <div className="grid gap-6 lg:grid-cols-3">
        <Kart>
          <KartBaslik><KartAdi>Abonelik</KartAdi></KartBaslik>
          <KartIcerik className="space-y-1 text-sm">
            <p>Paket: <b>{d.paket?.ad}</b> ({d.abonelik?.periyot})</p>
            <p>Durum: <b>{d.abonelik?.durum}</b></p>
            {d.abonelik?.denemeBitis && <p>Deneme bitişi: {tarihYazi(d.abonelik.denemeBitis)}</p>}
            {d.abonelik?.donemBitis && <p>Dönem sonu: {tarihYazi(d.abonelik.donemBitis)}</p>}
            {d.abonelik?.ekSureBitis && <p>Ek süre: {tarihYazi(d.abonelik.ekSureBitis)}</p>}
            {d.abonelik?.iyzicoAbonelikRef && <p className="font-mono text-xs">{d.abonelik.iyzicoAbonelikRef}</p>}
          </KartIcerik>
        </Kart>
        <Kart className="lg:col-span-2">
          <KartBaslik><KartAdi>İşlemler</KartAdi></KartBaslik>
          <KartIcerik>
            <AdminFirmaIslemleri id={id} durum={d.firma.durum} paketler={d.paketler} mevcutPaketId={d.paket?.id ?? null} />
          </KartIcerik>
        </Kart>
        <Kart>
          <KartBaslik><KartAdi>Kullanıcılar</KartAdi></KartBaslik>
          <KartIcerik>
            <ul className="divide-y text-sm">
              {d.uyeler.map((u) => <li key={u.eposta} className="py-1.5">{u.ad} <span className="text-muted-foreground">{u.eposta}</span> {!u.aktif && <Rozet tur="gri">pasif</Rozet>}</li>)}
            </ul>
          </KartIcerik>
        </Kart>
        <Kart className="lg:col-span-2">
          <KartBaslik><KartAdi>Destek erişim kaydı (görüntüleme modu)</KartAdi></KartBaslik>
          <KartIcerik>
            <ul className="divide-y text-sm">
              {d.erisimler.map((e, i) => (
                <li key={i} className="py-1.5">{tarihSaatYazi(e.baslangic)} — <b>{e.admin}</b>: {e.sebep} <span className="text-xs text-muted-foreground">{e.ip}</span></li>
              ))}
              {d.erisimler.length === 0 && <li className="py-1.5 text-muted-foreground">Erişim yok</li>}
            </ul>
          </KartIcerik>
        </Kart>
      </div>
    </>
  );
}
