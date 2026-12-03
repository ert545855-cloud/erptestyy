import Link from "next/link";
import { Globe, ShieldCheck } from "lucide-react";
import { sql } from "drizzle-orm";
import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { alanSatisiAcik } from "@/modules/magaza/alan/entri";
import { env } from "@/lib/env";
import { alanDogrula, alanEkle, alanKaldir } from "./islemler";

const input = "min-w-0 rounded-lg border bg-background px-3 py-2";
const button =
  "rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-muted";

export default async function Alanlar({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{ bilgi?: string }>;
}) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "ayarlar", "duzenle");
  const alanlar = await kiraciOku(k, (tx) =>
    tx.execute<{
      id: string;
      alan: string;
      kod: string;
      dogrulandi: boolean;
      islem_no: string | null;
    }>(sql`
    select id, alan, kod, dogrulandi, islem_no from erp.magaza_alanlari order by alan
  `),
  );
  const { bilgi } = await searchParams;
  return (
    <main className="mx-auto max-w-4xl space-y-6">
      <Link
        className="text-sm text-muted-foreground underline"
        href={`${k.taban}/magaza`}
      >
        Mağaza yönetimi
      </Link>
      <header className="space-y-2">
        <Globe className="text-blue-600" />
        <h1 className="text-3xl font-bold tracking-tight">Alan adları</h1>
        <p className="text-muted-foreground">
          Müşterilerinizin mağazanıza ulaşacağı adresi belirleyin.
        </p>
      </header>
      {bilgi && (
        <p role="status" className="rounded-xl bg-muted p-4">
          {bilgi}
        </p>
      )}
      <form
        action={alanEkle}
        className="space-y-3 rounded-2xl border bg-card p-5"
      >
        <label className="block text-sm font-semibold" htmlFor="alan">
          Mağaza alan adı
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            className={input}
            name="alan"
            id="alan"
            required
            maxLength={253}
            placeholder="butik.com"
            autoCapitalize="none"
          />
          <button className={button} name="islem" value="bagla">
            Mevcut alanımı bağla
          </button>
          {alanSatisiAcik() && (
            <button
              className="rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground"
              name="islem"
              value="satin-al"
            >
              Alan adı satın al
            </button>
          )}
        </div>
        {alanSatisiAcik() ? (
          <p className="text-sm text-muted-foreground">
            Uygunluk ve fiyat sağlayıcının ödeme ekranında gösterilir. Satın
            alma sonrası DNS kayıtları otomatik eklenir.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Alan adını bir kayıt kuruluşundan alıp burada bağlayabilirsiniz.
            Panelden satın alma için platformun Entri Sell hesabı gerekir.
          </p>
        )}
      </form>
      {alanlar.map((a) => (
        <section
          key={a.id}
          className="space-y-3 rounded-2xl border bg-card p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{a.alan}</h2>
            {a.dogrulandi ? (
              <span className="flex items-center gap-2 text-sm">
                <ShieldCheck size={16} /> Doğrulandı
              </span>
            ) : (
              <span className="text-sm text-muted-foreground">
                DNS doğrulaması bekleniyor
              </span>
            )}
          </div>
          {a.dogrulandi ? (
            <a className="underline" href={`https://${a.alan}`}>
              Mağazayı aç
            </a>
          ) : (
            <>
              <p className="text-sm">
                DNS panelinde bu alanı{" "}
                {process.env.STOREFRONT_IPV4 ? (
                  <>
                    <strong>A</strong> kaydıyla{" "}
                    <code>{process.env.STOREFRONT_IPV4}</code> adresine
                  </>
                ) : (
                  <>
                    mağaza sunucusunun IP adresine (alt alan için CNAME hedefi{" "}
                    <code>{env().ROOT_DOMAIN.split(":")[0]}</code>)
                  </>
                )}{" "}
                yönlendirin. Aşağıdaki TXT kaydı alan sahipliğini doğrular.
              </p>
              <dl className="grid gap-2 rounded-lg bg-muted p-3 text-sm">
                <dt>TXT kayıt adı</dt>
                <dd className="break-all font-mono">_swipeverse.{a.alan}</dd>
                <dt>TXT değeri</dt>
                <dd className="break-all font-mono">{a.kod}</dd>
              </dl>
              <form
                action={alanDogrula}
                className="flex flex-wrap items-end gap-2"
              >
                <input type="hidden" name="id" value={a.id} />
                {a.islem_no && (
                  <label className="grid gap-1 text-sm">
                    Satın alınan alan
                    <input
                      className={input}
                      name="hedef"
                      defaultValue={a.alan}
                      required
                    />
                  </label>
                )}
                <button className={button}>DNS kaydını doğrula</button>
              </form>
            </>
          )}
          <form action={alanKaldir}>
            <input type="hidden" name="id" value={a.id} />
            <button className="text-sm text-muted-foreground underline">
              Bağlantıyı kaldır
            </button>
          </form>
        </section>
      ))}
    </main>
  );
}
