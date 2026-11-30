import "server-only";
import { eq } from "drizzle-orm";
import type { Tx } from "@/db";
import { firmaAyarlari, firmalar } from "@/db/schema";
import { belgePdf, type BelgePdfVerisi } from "@/lib/pdf";
import { HAZIR_TEMALAR } from "@/lib/tema";
import { tl } from "@/lib/para";
import { tarihYazi } from "@/lib/tarih";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import { BELGE_TURLERI, BELGE_YONLERI } from "./sema";
import { belgeDetay, BelgeHatasi } from "./servis";

export async function belgePdfOlustur(tx: Tx, id: string): Promise<{ pdf: Buffer; dosyaAdi: string; detay: NonNullable<Awaited<ReturnType<typeof belgeDetay>>> }> {
  const d = await belgeDetay(tx, id);
  if (!d) throw new BelgeHatasi("Belge bulunamadı");
  const [f] = await tx
    .select({ firma: firmalar, tema: firmaAyarlari.tema })
    .from(firmalar)
    .leftJoin(firmaAyarlari, eq(firmaAyarlari.firmaId, firmalar.id))
    .where(eq(firmalar.id, d.firmaId));
  const tema = f?.tema ?? {};
  const veri: BelgePdfVerisi = {
    firma: {
      ad: f?.firma.ad ?? "",
      vergiNo: f?.firma.vergiNo,
      vergiDairesi: f?.firma.vergiDairesi,
      adres: f?.firma.adres,
      telefon: f?.firma.telefon,
      eposta: f?.firma.eposta,
    },
    belge: {
      baslik: `${BELGE_YONLERI[d.yon]} ${BELGE_TURLERI[d.tur]}`,
      belgeNo: d.belgeNo,
      tarih: d.tarih,
      vadeTarihi: d.vadeTarihi,
      notlar: d.notlar,
      araToplamKurus: d.araToplamKurus,
      iskontoKurus: d.iskontoKurus,
      kdvToplamKurus: d.kdvToplamKurus,
      genelToplamKurus: d.genelToplamKurus,
    },
    cari: d.cari
      ? { unvan: d.cari.unvan, vergiNo: d.cari.vergiNo, tcKimlikNo: d.cari.tcKimlikNo, vergiDairesi: d.cari.vergiDairesi, adres: d.cari.adres }
      : null,
    satirlar: d.satirlar,
    anaRenk: tema.anaRenk ?? HAZIR_TEMALAR[tema.hazirTema ?? "okyanus"]?.anaRenk,
  };
  return { pdf: await belgePdf(veri), dosyaAdi: `${d.belgeNo}.pdf`, detay: d };
}

/** Belgeyi PDF eki ile cariye e-postalar (kuyruk üzerinden) */
export async function belgeEpostala(tx: Tx, firmaId: string, id: string, alici?: string) {
  const { pdf, dosyaAdi, detay } = await belgePdfOlustur(tx, id);
  const hedef = alici ?? detay.cari?.eposta;
  if (!hedef) throw new BelgeHatasi("Carinin e-posta adresi tanımlı değil");
  await epostaKuyrugaEkle(tx, {
    firmaId,
    alici: hedef,
    sablon: detay.tur === "teklif" ? "teklif" : "fatura",
    veri: {
      cari: detay.cari?.unvan ?? "",
      belge_no: detay.belgeNo,
      tarih: tarihYazi(detay.tarih),
      tutar: tl(detay.genelToplamKurus),
      vade: tarihYazi(detay.vadeTarihi ?? detay.tarih),
    },
    ekler: [{ ad: dosyaAdi, base64: pdf.toString("base64"), tur: "application/pdf" }],
  });
  return hedef;
}
