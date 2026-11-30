"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { islem, KullaniciHatasi } from "@/lib/islem";
import { aktifSlug, izinVar, islemIzni, kiraciGetir, kiraciOku } from "@/modules/kiraci/baglam";
import { asistanSor, fistenAlisTaslagi, type Mesaj, type Vt } from "@/modules/asistan/servis";
import { MODULLER, type Modul } from "@/modules/yetki/izinler";

async function asistanKiracisi() {
  const k = await kiraciGetir(await aktifSlug());
  if (!k.aktifEklentiler.has("asistan")) throw new KullaniciHatasi("Asistan eklentisi bu firmada etkin değil.");
  const vt: Vt = (fn) => kiraciOku(k, fn);
  return { k, vt };
}

const gecmisSemasi = z
  .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) }))
  .max(24)
  .catch([]);

export type SohbetSonucu = { ok: true; yanit: string; gecmis: Mesaj[] } | { ok: false; mesaj: string };

export async function asistanSorEylemi(gecmis: unknown, soru: string): Promise<SohbetSonucu> {
  const s = await islem(async () => {
    const { k, vt } = await asistanKiracisi();
    const izinli = new Set((Object.keys(MODULLER) as Modul[]).filter((m) => izinVar(k, m)));
    return asistanSor(vt, { firmaId: k.firma.id, firmaAdi: k.firma.ad, izinliModuller: izinli }, gecmisSemasi.parse(gecmis), String(soru).slice(0, 2000));
  });
  return s.ok && s.veri ? { ok: true, yanit: s.veri.yanit, gecmis: s.veri.mesajlar } : { ok: false, mesaj: s.mesaj ?? "İşlem başarısız." };
}

export type FisSonucu = { ok: true; belgeId: string; mesaj: string } | { ok: false; mesaj: string };

export async function fisOkuEylemi(fd: FormData): Promise<FisSonucu> {
  const s = await islem(async () => {
    const { k, vt } = await asistanKiracisi();
    islemIzni(k, "satis", "olustur");
    const dosya = fd.get("dosya");
    if (!(dosya instanceof File) || dosya.size === 0) throw new KullaniciHatasi("Bir fotoğraf ya da PDF seçin.");
    const r = await fistenAlisTaslagi(vt, k, { bayt: Buffer.from(await dosya.arrayBuffer()), tur: dosya.type });
    revalidatePath("/f/[firma]/belgeler/alis", "page");
    return r;
  });
  if (!s.ok || !s.veri) return { ok: false, mesaj: s.mesaj ?? "İşlem başarısız." };
  const { belgeId, eslesen, satir } = s.veri;
  return { ok: true, belgeId, mesaj: `Taslak alış faturası hazır: ${satir} satırın ${eslesen} tanesi ürünlerinizle eşleşti. Kontrol edip onaylayın.` };
}
