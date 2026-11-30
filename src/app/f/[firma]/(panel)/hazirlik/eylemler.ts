"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { islem, type IslemSonucu } from "@/lib/islem";
import { aktifSlug, islemIzni, kiraciGetir, kiraciIslemiYap, kiraciOku } from "@/modules/kiraci/baglam";
import { etiketAl, etiketIptal, type Vt } from "@/modules/kargo/servis";
import { durumDegistir } from "@/modules/hazirlik/servis";

const sema = z.object({
  idler: z.array(z.string().uuid()).min(1, "Sipariş seçin").max(200),
  yeni: z.enum(["bekliyor", "toplandi", "paketlendi", "kargolandi"]),
  faturala: z.boolean().default(false),
  kargoFirmasi: z.string().trim().max(60).optional(),
  takipNo: z.string().trim().max(60).optional(),
});

const ADLAR = { bekliyor: "hazırlanacaklara alındı", toplandi: "toplandı", paketlendi: "paketlendi", kargolandi: "kargoya verildi" };

export async function hazirlikEylemi(_: IslemSonucu | null, fd: FormData): Promise<IslemSonucu> {
  return islem(async () => {
    const g = sema.parse({
      idler: JSON.parse(String(fd.get("idler") ?? "[]")),
      yeni: fd.get("yeni"),
      faturala: fd.get("faturala") === "on",
      kargoFirmasi: (fd.get("kargoFirmasi") as string | null) || undefined,
      takipNo: (fd.get("takipNo") as string | null) || undefined,
    });
    const r = await kiraciIslemiYap("satis", "olustur", (tx, k, olay) =>
      durumDegistir(tx, k, g.idler, g.yeni, { faturala: g.faturala, kargoFirmasi: g.kargoFirmasi, takipNo: g.takipNo }, olay),
    );
    revalidatePath("/f/[firma]/hazirlik", "page");
    return `${g.idler.length} sipariş ${ADLAR[g.yeni]}${r.faturalanan ? `; ${r.faturalanan} fatura kesildi` : ""}.`;
  }).then((s) => ({ ...s, mesaj: s.ok ? String(s.veri) : s.mesaj }));
}

async function kargoBaglami() {
  const k = await kiraciGetir(await aktifSlug());
  islemIzni(k, "satis", "olustur");
  const vt: Vt = (fn) => kiraciOku(k, fn);
  return vt;
}

/** Seçilen siparişler için Geliver'den kargo etiketi */
export async function kargoEtiketEylemi(idler: string[]): Promise<IslemSonucu & { sonuclar?: { id: string; no: string | null; ok: boolean; mesaj: string }[] }> {
  const s = await islem(async () => etiketAl(await kargoBaglami(), z.array(z.string().uuid()).min(1, "Sipariş seçin").max(30).parse(idler)));
  revalidatePath("/f/[firma]/hazirlik", "page");
  if (!s.ok || !s.veri) return { ok: false, mesaj: s.mesaj };
  const basarili = s.veri.filter((x) => x.ok).length;
  const hatalar = s.veri.filter((x) => !x.ok).map((x) => `#${x.no ?? "?"}: ${x.mesaj}`);
  return {
    ok: basarili > 0,
    mesaj: [basarili ? `${basarili} etiket alındı.` : "Etiket alınamadı.", ...hatalar].join(" "),
    sonuclar: s.veri,
  };
}

export async function kargoIptalEylemi(id: string): Promise<IslemSonucu> {
  const s = await islem(async () => etiketIptal(await kargoBaglami(), z.string().uuid().parse(id)), "Etiket iptal edildi.");
  revalidatePath("/f/[firma]/hazirlik", "page");
  return s;
}
