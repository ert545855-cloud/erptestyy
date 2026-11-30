import { kiraciGetir, kiraciOku, sayfaIzni } from "@/modules/kiraci/baglam";
import { BELGE_TURLERI, BELGE_YONLERI } from "@/modules/satis/sema";
import { Kart, SayfaBasligi } from "@/components/ui";
import { tarihYazi } from "@/lib/tarih";
import { BelgeFormu } from "../belge-formu";
import { belgeFormVerisi } from "../form-verisi";

export const metadata = { title: "Yeni belge" };

export default async function YeniBelge({
  params,
  searchParams,
}: {
  params: Promise<{ firma: string }>;
  searchParams: Promise<{ yon?: string; tur?: string; cari?: string }>;
}) {
  const k = await kiraciGetir((await params).firma);
  sayfaIzni(k, "satis", "olustur");
  const s = await searchParams;
  const yon = s.yon === "alis" ? "alis" : "satis";
  const tur = (["teklif", "siparis", "irsaliye", "fatura"].includes(s.tur ?? "") ? s.tur : "fatura") as keyof typeof BELGE_TURLERI;
  const v = await kiraciOku(k, (tx) => belgeFormVerisi(tx, yon));
  return (
    <>
      <SayfaBasligi baslik={`Yeni ${BELGE_YONLERI[yon].toLocaleLowerCase("tr-TR")} ${BELGE_TURLERI[tur].toLocaleLowerCase("tr-TR")}`} />
      <Kart className="p-5">
        <BelgeFormu
          taban={k.taban}
          cariler={v.cariler}
          urunler={v.urunler}
          depolar={v.depolar}
          kdvOranlari={v.kdvOranlari}
          varsayilan={{
            tur,
            yon,
            cariId: s.cari ?? "",
            depoId: v.depolar[0]?.id ?? "",
            tarih: tarihYazi(new Date()),
            vadeTarihi: "",
            notlar: "",
            kdvDahilFiyat: false,
            satirlar: [],
          }}
        />
      </Kart>
    </>
  );
}
