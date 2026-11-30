import "server-only";
import { and, eq } from "drizzle-orm";
import { after } from "next/server";
import type { Tx } from "@/db";
import { firmaEklentileri, webhookAbonelikleri } from "@/db/schema";
import { firmaAdresi } from "@/lib/adresler";
import { eklentiHaritasi } from "./kayit-defteri";
import type { OlayAdi, OlayVerileri, WebhookOzeti } from "./tipler";

type SonrakiIs = () => Promise<void>;

/**
 * İstek başına olay toplayıcı.
 * yay(): aktif eklentilerin transaction içi işleyicilerini hemen çalıştırır,
 * transaction sonrası işleyicileri sıraya alır. bitir(): commit'ten sonra çağrılır.
 */
export class OlayToplayici {
  private sonrakiler: SonrakiIs[] = [];
  private aktifler: { kod: string; ayarlar: Record<string, unknown> }[] | null = null;

  constructor(
    private readonly firmaId: string,
    private readonly firmaSlug: string,
    private readonly kullaniciId: string | null,
  ) {}

  private async aktifEklentiler(tx: Tx) {
    if (this.aktifler) return this.aktifler;
    this.aktifler = await tx
      .select({ kod: firmaEklentileri.eklentiKod, ayarlar: firmaEklentileri.ayarlar })
      .from(firmaEklentileri)
      .where(and(eq(firmaEklentileri.firmaId, this.firmaId), eq(firmaEklentileri.aktif, true)));
    return this.aktifler;
  }

  async yay<O extends OlayAdi>(tx: Tx, olay: O, veri: OlayVerileri[O]): Promise<void> {
    const aktifler = await this.aktifEklentiler(tx);
    const adres = (yol = "/") => firmaAdresi(this.firmaSlug, yol);
    let webhooklar: WebhookOzeti[] | null = null;

    for (const { kod, ayarlar } of aktifler) {
      const e = eklentiHaritasi.get(kod);
      if (!e) continue;
      const isleyici = e.olaylar?.[olay];
      if (isleyici) {
        await isleyici({ tx, firmaId: this.firmaId, kullaniciId: this.kullaniciId, ayarlar, adres }, veri);
      }
      const sonraki = e.sonrakiOlaylar?.[olay];
      if (sonraki) {
        if (webhooklar === null) {
          webhooklar = await tx
            .select({
              id: webhookAbonelikleri.id,
              url: webhookAbonelikleri.url,
              olaylar: webhookAbonelikleri.olaylar,
              gizliAnahtar: webhookAbonelikleri.gizliAnahtar,
            })
            .from(webhookAbonelikleri)
            .where(and(eq(webhookAbonelikleri.firmaId, this.firmaId), eq(webhookAbonelikleri.aktif, true)));
        }
        const wh = webhooklar;
        this.sonrakiler.push(() =>
          sonraki({ firmaId: this.firmaId, kullaniciId: this.kullaniciId, ayarlar, adres, webhooklar: wh }, veri),
        );
      }
    }
  }

  /** Commit'ten sonra: yanıt gönderildikten sonra arka planda çalıştır */
  bitir(): void {
    const isler = this.sonrakiler.splice(0);
    if (isler.length === 0) return;
    const calistir = async () => {
      for (const is of isler) {
        try {
          await is();
        } catch (e) {
          console.error("[eklenti] sonraki olay hatası:", e);
        }
      }
    };
    try {
      after(calistir);
    } catch {
      void calistir(); // istek bağlamı dışında (cron, test)
    }
  }
}
