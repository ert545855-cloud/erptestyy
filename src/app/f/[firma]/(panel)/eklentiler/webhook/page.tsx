import { desc } from "drizzle-orm";
import { webhookAbonelikleri } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar, sayfaIzni } from "@/modules/kiraci/baglam";
import { WEBHOOK_OLAYLARI } from "@/eklentiler/webhook";
import { Kart, KartAciklama, KartAdi, KartBaslik, KartIcerik, SayfaBasligi, Uyari } from "@/components/ui";
import { WebhookFormu, WebhookSil } from "./formlar";

export const metadata = { title: "Webhook'lar" };

export default async function Webhooklar({ params }: { params: Promise<{ firma: string }> }) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "eklentiler");
  const liste = await kiraciOku(k, (tx) =>
    tx.select({ id: webhookAbonelikleri.id, url: webhookAbonelikleri.url, olaylar: webhookAbonelikleri.olaylar, aktif: webhookAbonelikleri.aktif }).from(webhookAbonelikleri).orderBy(desc(webhookAbonelikleri.createdAt)),
  );
  const duzenler = izinVar(k, "eklentiler", "duzenle") && !k.saltOkunur;
  return (
    <>
      <SayfaBasligi baslik="Webhook'lar" aciklama="Olaylar JSON olarak POST edilir. İmza: x-erp-imza = HMAC-SHA256(gizli, `${x-erp-zaman}.${gövde}`)" />
      {!k.aktifEklentiler.has("webhook") && <Uyari tur="uyari" className="mb-4">Webhook eklentisi kapalı; olaylar gönderilmez.</Uyari>}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          {liste.map((w) => (
            <Kart key={w.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm">{w.url}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{w.olaylar.join(", ")}</p>
                </div>
                {duzenler && <WebhookSil id={w.id} />}
              </div>
            </Kart>
          ))}
          {liste.length === 0 && <p className="text-sm text-muted-foreground">Henüz webhook yok.</p>}
        </div>
        {duzenler && (
          <Kart>
            <KartBaslik>
              <KartAdi>Yeni webhook</KartAdi>
              <KartAciklama>Gizli anahtar yalnızca bir kez gösterilir.</KartAciklama>
            </KartBaslik>
            <KartIcerik>
              <WebhookFormu olaylar={WEBHOOK_OLAYLARI} />
            </KartIcerik>
          </Kart>
        )}
      </div>
    </>
  );
}
