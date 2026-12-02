import "server-only";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { arizaKategorileri, firmaAyarlari } from "@/db/schema";
import { KullaniciHatasi } from "@/lib/islem";
import { paketteVar, type Kiraci } from "@/modules/kiraci/baglam";
import type { Modul } from "@/modules/yetki/izinler";
import { modulleriTamamla, SECILEBILIR_MODULLER } from "./moduller";

export const VARSAYILAN_ARIZA_KATEGORILERI = [
  "Elektrik",
  "Su ve tesisat",
  "Klima / havalandırma",
  "Asansör ve yürüyen merdiven",
  "Yangın ve güvenlik sistemleri",
  "Aydınlatma",
  "İnşaat, boya, cam",
  "Temizlik",
  "Otopark",
  "Diğer",
];

const dizi = z.preprocess((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]), z.array(z.string()));

export const kurulumSemasi = z.object({
  moduller: dizi.refine((d) => d.length > 0, "En az bir özellik seçin"),
  /** Arıza modülü seçildiyse: satır başına bir kategori */
  arizaKategorileri: z
    .string()
    .optional()
    .transform((v) =>
      [...new Set((v ?? "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean))].slice(0, 50).map((s) => s.slice(0, 60)),
    ),
});

type B = Pick<Kiraci, "firma" | "paket">;

/** Seçimi doğrular: paketteki modüllerle sınırlar, gerekli modülleri ekler */
export function secimiDogrula(k: Pick<Kiraci, "paket">, secim: string[]): string[] {
  const moduller = modulleriTamamla(secim);
  const disarida = moduller.filter((m) => !paketteVar(k, m as Modul));
  if (disarida.length) {
    const adlar = disarida.map((m) => SECILEBILIR_MODULLER.find((x) => x.kod === m)?.ad ?? m);
    throw new KullaniciHatasi(`${adlar.join(", ")} paketinizde yok. Paketinizi yükseltin ya da bu seçimi kaldırın.`);
  }
  if (!moduller.length) throw new KullaniciHatasi("En az bir özellik seçin");
  return moduller;
}

/** Firmanın kullandığı modülleri kaydeder; arıza modülü yeni açıldıysa başlangıç kategorilerini ekler */
export async function modulleriKaydet(tx: Tx, k: B, secim: string[], kategoriler?: string[], kurulum = false) {
  const moduller = secimiDogrula(k, secim);
  await tx
    .update(firmaAyarlari)
    .set({ moduller, ...(kurulum ? { kurulumTamamAt: new Date() } : {}) })
    .where(eq(firmaAyarlari.firmaId, k.firma.id));

  if (moduller.includes("ariza")) {
    const [r] = await tx.select({ n: sql<number>`count(*)::int` }).from(arizaKategorileri);
    if (!r?.n) {
      const liste = kategoriler?.length ? kategoriler : VARSAYILAN_ARIZA_KATEGORILERI;
      await tx.insert(arizaKategorileri).values(liste.map((ad, i) => ({ firmaId: k.firma.id, ad, sira: i })));
    }
  }
  return moduller;
}
