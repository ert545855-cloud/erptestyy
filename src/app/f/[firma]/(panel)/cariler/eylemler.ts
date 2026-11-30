"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { kiraciIslemi } from "@/db";
import { cariler, firmalar } from "@/db/schema";
import { formVerisi, islem, KullaniciHatasi, type IslemSonucu } from "@/lib/islem";
import { kurusaCevir, tl } from "@/lib/para";
import { bekleyenleriGonder, hemenGonder, mesajKuyrugaEkle } from "@/modules/mesaj/servis";
import { odemeLinkiIptal, odemeLinkiOlustur } from "@/modules/tahsilat/servis";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import { kiraciIslemiYap } from "@/modules/kiraci/baglam";
import { cariSemasi, tahsilatSemasi } from "@/modules/cari/sema";
import { cariKaydet, cariSil, tahsilatOdemeKaydet } from "@/modules/cari/servis";

export async function cariKaydetEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = cariSemasi.parse(formVerisi(fd));
    const taban = String(fd.get("taban") ?? "");
    const id = await kiraciIslemiYap("cari", g.id ? "duzenle" : "olustur", (tx, k, olay) => cariKaydet(tx, k, g, olay));
    return g.id ? undefined : { yonlendir: `${taban}/cariler/${id}` };
  }, "Cari kaydedildi");
}

export async function cariSilEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = String(fd.get("id"));
    await kiraciIslemiYap("cari", "sil", (tx, k) => cariSil(tx, k, id));
    return { yonlendir: `${String(fd.get("taban") ?? "")}/cariler` };
  }, "Cari silindi");
}

export async function tahsilatEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = tahsilatSemasi.parse(formVerisi(fd));
    await kiraciIslemiYap("cari", "olustur", (tx, k, olay) => tahsilatOdemeKaydet(tx, k, g, olay));
  }, "Kaydedildi");
}

/* ------------------------- Mesaj ve ödeme bağlantısı ------------------------- */


/** Cariye ödeme bağlantısı açar; istenirse SMS/WhatsApp ve e-postayla gönderir */
export async function odemeLinkiEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = z
      .object({
        cariId: z.string().uuid(),
        tutar: z.string().transform((v, ctx) => {
          try {
            return kurusaCevir(v);
          } catch {
            ctx.addIssue({ code: "custom", message: "Tutarı girin" });
            return z.NEVER;
          }
        }),
        aciklama: z.string().trim().max(200).optional(),
        mesaj: z.boolean(),
        eposta: z.boolean(),
      })
      .parse({ cariId: fd.get("cariId"), tutar: String(fd.get("tutar") ?? ""), aciklama: (fd.get("aciklama") as string) || undefined, mesaj: fd.get("mesaj") === "on", eposta: fd.get("eposta") === "on" });
    const sonuc = await kiraciIslemiYap("cari", "olustur", async (tx, k) => {
      const link = await odemeLinkiOlustur(tx, { firmaId: k.firma.id, kullaniciId: k.kullanici.id, cariId: g.cariId, tutarKurus: g.tutar, aciklama: g.aciklama ?? null });
      const [c] = await tx.select().from(cariler).where(eq(cariler.id, g.cariId));
      const [f] = await tx.select({ ad: firmalar.ad }).from(firmalar).where(eq(firmalar.id, k.firma.id));
      const metin = `Sayın ${c!.unvan}, ${f!.ad} firmasına ${tl(g.tutar)} ödemenizi kartla güvenle yapmak için: ${link.url}`;
      let mesajId: string | null = null;
      if (g.mesaj) {
        mesajId = await mesajKuyrugaEkle(tx, { firmaId: k.firma.id, kanal: "otomatik", alici: c!.telefon, metin, kaynak: "odeme_linki", cariId: g.cariId, kullaniciId: k.kullanici.id });
        if (!mesajId) throw new KullaniciHatasi(c!.telefon ? "SMS/WhatsApp bağlı değil." : "Carinin cep telefonu kayıtlı değil.");
      }
      if (g.eposta) {
        if (!c!.eposta) throw new KullaniciHatasi("Carinin e-posta adresi kayıtlı değil.");
        await epostaKuyrugaEkle(tx, {
          firmaId: k.firma.id,
          alici: c!.eposta,
          sablon: "tahsilat_hatirlatma",
          veri: { cari: c!.unvan, tutar: tl(g.tutar), vade: "-", odeme_satiri: `Kartla güvenle ödemek için: ${link.url}` },
        });
      }
      return { link, mesajId, k };
    });
    if (sonuc.mesajId) {
      await hemenGonderBekleyen(sonuc.k.db).catch(() => undefined);
    }
    return `Ödeme bağlantısı hazır${g.mesaj ? ", mesaj gönderildi" : ""}${g.eposta ? ", e-posta kuyruğa alındı" : ""}.`;
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

async function hemenGonderBekleyen(db: Parameters<typeof kiraciIslemi>[0]) {
  await bekleyenleriGonder((fn) => kiraciIslemi(db, fn), 5);
}

export async function odemeLinkiIptalEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const id = z.string().uuid().parse(fd.get("id"));
    await kiraciIslemiYap("cari", "olustur", (tx) => odemeLinkiIptal(tx, id));
  }, "Bağlantı iptal edildi");
}

/** Cariye serbest metinli SMS/WhatsApp (bilgilendirme) */
export async function cariMesajEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = z.object({ cariId: z.string().uuid(), metin: z.string().trim().min(2, "Mesaj yazın").max(900) }).parse({ cariId: fd.get("cariId"), metin: fd.get("metin") });
    const { k, telefon } = await kiraciIslemiYap("cari", "olustur", async (tx, k) => {
      const [c] = await tx.select({ telefon: cariler.telefon }).from(cariler).where(eq(cariler.id, g.cariId));
      if (!c?.telefon) throw new KullaniciHatasi("Carinin cep telefonu kayıtlı değil.");
      return { k, telefon: c.telefon };
    });
    await hemenGonder((fn) => kiraciIslemi(k.db, fn), { firmaId: k.firma.id, kanal: "otomatik", alici: telefon, metin: g.metin, kaynak: "manuel", cariId: g.cariId, kullaniciId: k.kullanici.id });
    return "Mesaj gönderildi.";
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}
