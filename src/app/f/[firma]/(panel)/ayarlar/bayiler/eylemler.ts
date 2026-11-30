"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { kiraciIslemi } from "@/db";
import { bayiler, cariler, firmalar } from "@/db/schema";
import { islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { kurusaCevir } from "@/lib/para";
import { kiraciIslemiYap } from "@/modules/kiraci/baglam";
import { bayiAdresi, bayiAnahtarYenile, bayiKaydet } from "@/modules/bayi/servis";
import { bekleyenleriGonder, mesajKuyrugaEkle } from "@/modules/mesaj/servis";

const sonuc = (s: IslemSonucu) => ({ ...s, mesaj: s.ok ? String(s.veri ?? s.mesaj ?? "") : s.mesaj });

export async function bayiKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = z
      .object({
        cariId: z.string().uuid("Cari seçin"),
        iskonto: z.coerce.number({ error: "Sayı girin" }).min(0).max(90, "En fazla %90"),
        min: z.string().transform((v) => (v.trim() ? kurusaCevir(v) : 0)),
        stokGizle: z.boolean(),
        aktif: z.boolean(),
      })
      .parse({
        cariId: fd.get("cariId"),
        iskonto: String(fd.get("iskonto") ?? "0").replace(",", ".") || "0",
        min: String(fd.get("min") ?? ""),
        stokGizle: fd.get("stokGizle") === "on",
        aktif: fd.get("aktif") !== "kapali",
      });
    await kiraciIslemiYap("ayarlar", "duzenle", (tx, k) =>
      bayiKaydet(tx, { firmaId: k.firma.id, kullaniciId: k.kullanici.id, cariId: g.cariId, iskontoYuzde: g.iskonto, minSiparisKurus: g.min, stokGizle: g.stokGizle, aktif: g.aktif }),
    );
    revalidatePath("/f/[firma]/ayarlar/bayiler", "page");
    return "Bayi kaydedildi.";
  }).then(sonuc);
}

export async function bayiIslemEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = z.string().uuid().parse(fd.get("id"));
    const tur = z.enum(["yenile", "gonder", "kapat", "ac"]).parse(fd.get("islem"));
    const r = await kiraciIslemiYap("ayarlar", "duzenle", async (tx, k) => {
      const [b] = await tx.select().from(bayiler).where(eq(bayiler.id, id));
      if (!b) throw new KullaniciHatasi("Bayi bulunamadı.");
      if (tur === "yenile") {
        await bayiAnahtarYenile(tx, id);
        return { mesaj: "Yeni bağlantı oluşturuldu; eski bağlantı artık çalışmaz.", k, gonderildi: false };
      }
      if (tur === "kapat" || tur === "ac") {
        await tx.update(bayiler).set({ aktif: tur === "ac" }).where(eq(bayiler.id, id));
        return { mesaj: tur === "ac" ? "Bayi erişimi açıldı." : "Bayi erişimi kapatıldı.", k, gonderildi: false };
      }
      const [c] = await tx.select({ unvan: cariler.unvan, telefon: cariler.telefon }).from(cariler).where(eq(cariler.id, b.cariId));
      const [f] = await tx.select({ ad: firmalar.ad }).from(firmalar).where(eq(firmalar.id, k.firma.id));
      const m = await mesajKuyrugaEkle(tx, {
        firmaId: k.firma.id,
        kanal: "otomatik",
        alici: c?.telefon,
        metin: `Sayın ${c?.unvan}, ${f?.ad} bayi sipariş ekranınız: ${bayiAdresi(b)} (bu bağlantıyı paylaşmayın)`,
        kaynak: "bayi",
        cariId: b.cariId,
        kullaniciId: k.kullanici.id,
      });
      if (!m) throw new KullaniciHatasi(c?.telefon ? "SMS/WhatsApp bağlı değil; bağlantıyı kopyalayıp iletin." : "Carinin cep telefonu kayıtlı değil.");
      return { mesaj: "Bağlantı mesajla gönderildi.", k, gonderildi: true };
    });
    if (r.gonderildi) await bekleyenleriGonder((fn) => kiraciIslemi(r.k.db, fn), 5).catch(() => undefined);
    revalidatePath("/f/[firma]/ayarlar/bayiler", "page");
    return r.mesaj;
  }).then(sonuc);
}
