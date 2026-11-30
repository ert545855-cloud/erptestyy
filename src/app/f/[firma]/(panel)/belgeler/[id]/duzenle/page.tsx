import { notFound, redirect } from "next/navigation";
import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { belgeDetay } from "@/modules/satis/servis";
import { Kart, SayfaBasligi } from "@/components/ui";
import { tarihYazi } from "@/lib/tarih";
import { tutarYazi } from "@/lib/para";
import { BelgeFormu } from "../../belge-formu";
import { belgeFormVerisi } from "../../form-verisi";

export default async function BelgeDuzenle({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const k = await kiraciGetir(firma);
  sayfaIzni(k, "satis", "duzenle");
  const v = await kiraciOku(k, async (tx) => {
    const d = await belgeDetay(tx, id);
    if (!d) return null;
    return { d, f: await belgeFormVerisi(tx, d.yon) };
  });
  if (!v) notFound();
  if (v.d.durum !== "taslak") redirect(`${k.taban}/belgeler/${id}`);
  const { d, f } = v;
  return (
    <>
      <SayfaBasligi baslik={`${d.belgeNo} düzenle`} />
      <Kart className="p-5">
        <BelgeFormu
          taban={k.taban}
          cariler={f.cariler}
          urunler={f.urunler}
          depolar={f.depolar}
          kdvOranlari={f.kdvOranlari}
          varsayilan={{
            id: d.id,
            tur: d.tur,
            yon: d.yon,
            cariId: d.cariId ?? "",
            depoId: d.depoId ?? f.depolar[0]?.id ?? "",
            tarih: tarihYazi(d.tarih),
            vadeTarihi: d.vadeTarihi ? tarihYazi(d.vadeTarihi) : "",
            notlar: d.notlar ?? "",
            kdvDahilFiyat: false,
            satirlar: d.satirlar.map((s) => ({
              urunId: s.urunId ?? "",
              aciklama: s.aciklama,
              miktar: String(Number(s.miktar)).replace(".", ","),
              birim: s.birim,
              birimFiyat: tutarYazi(s.birimFiyatKurus),
              iskontoYuzde: String(s.iskontoYuzdeX100 / 100).replace(".", ","),
              kdvOrani: String(s.kdvOrani),
            })),
          }}
        />
      </Kart>
    </>
  );
}
