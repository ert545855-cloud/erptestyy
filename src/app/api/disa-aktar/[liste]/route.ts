import { NextResponse, type NextRequest } from "next/server";
import { headers } from "next/headers";
import { desc, eq } from "drizzle-orm";
import { kasaHareketleri } from "@/db/schema";
import { kiraciGetir, kiraciOku, izinVar } from "@/modules/kiraci/baglam";
import type { Modul } from "@/modules/yetki/izinler";
import { urunListesi, stokHareketleriListesi } from "@/modules/stok/servis";
import { cariGetir, cariHareketListesi, cariListesi, yaslandirma } from "@/modules/cari/servis";
import { belgeListesi } from "@/modules/satis/servis";
import { satisRaporu, stokDegeriRaporu } from "@/modules/raporlar/servis";
import { BELGE_DURUMLARI, BELGE_TURLERI } from "@/modules/satis/sema";
import { tabloExcel, sablonExcel } from "@/lib/excel";
import { tabloPdf, type TabloSutunu } from "@/lib/pdf";
import { ICE_AKTARMA_BASLIKLARI, ICE_AKTARMA_ORNEK } from "@/modules/stok/ice-aktar";
import { isoTarih, bugunIso } from "@/lib/tarih";

export const runtime = "nodejs";

type Tablo = { baslik: string; modul: Modul; sutunlar: TabloSutunu[]; satirlar: Record<string, unknown>[]; altBaslik?: string };

function guvenliTarih(s: string | null, varsayilan: string) {
  try {
    return s ? isoTarih(s) : varsayilan;
  } catch {
    return varsayilan;
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ liste: string }> }) {
  const { liste } = await params;
  const sp = req.nextUrl.searchParams;
  const slug = (await headers()).get("x-firma-slug") ?? sp.get("firma");
  if (!slug) return NextResponse.json({ hata: "Firma belirtilmedi" }, { status: 400 });
  const k = await kiraciGetir(slug);
  const bicim = sp.get("bicim") === "pdf" ? "pdf" : "xlsx";

  if (liste === "urun-sablonu") {
    const b = await sablonExcel(ICE_AKTARMA_BASLIKLARI, ICE_AKTARMA_ORNEK);
    return dosya(b, "urun-aktarim-sablonu.xlsx");
  }

  const tablo = await kiraciOku(k, async (tx): Promise<Tablo | null> => {
    switch (liste) {
      case "urunler": {
        const l = await urunListesi(tx, { arama: sp.get("q") ?? undefined, kategoriId: sp.get("kategori") ?? undefined, kritik: sp.get("kritik") === "1", sayfaBoyutu: 500, sayfa: 1 });
        // Tümünü almak için sayfalayarak topla
        const satirlar = [...l.satirlar];
        for (let s = 2; satirlar.length < l.toplam && s <= 40; s++) {
          satirlar.push(...(await urunListesi(tx, { arama: sp.get("q") ?? undefined, sayfaBoyutu: 500, sayfa: s })).satirlar);
        }
        return {
          baslik: "Ürünler",
          modul: "stok",
          sutunlar: [
            { baslik: "Stok kodu", anahtar: "stokKodu" },
            { baslik: "Ürün", anahtar: "ad", genislik: "*" },
            { baslik: "Barkod", anahtar: "barkod" },
            { baslik: "Kategori", anahtar: "kategori" },
            { baslik: "Birim", anahtar: "birim" },
            { baslik: "Stok", anahtar: "stok", tip: "miktar" },
            { baslik: "Alış", anahtar: "alisFiyatiKurus", tip: "para" },
            { baslik: "Satış", anahtar: "satisFiyatiKurus", tip: "para" },
            { baslik: "KDV %", anahtar: "kdvOrani" },
          ],
          satirlar,
        };
      }
      case "cariler": {
        const l = await cariListesi(tx, { arama: sp.get("q") ?? undefined, tip: sp.get("tip") ?? undefined, sayfaBoyutu: 500 });
        return {
          baslik: "Cariler",
          modul: "cari",
          sutunlar: [
            { baslik: "Kod", anahtar: "kod" },
            { baslik: "Unvan", anahtar: "unvan", genislik: "*" },
            { baslik: "Vergi no", anahtar: "vergiNo" },
            { baslik: "Telefon", anahtar: "telefon" },
            { baslik: "E-posta", anahtar: "eposta" },
            { baslik: "Bakiye", anahtar: "bakiyeKurus", tip: "para" },
          ],
          satirlar: l.satirlar,
        };
      }
      case "belgeler": {
        const yon = sp.get("yon") === "alis" ? "alis" : "satis";
        const tur = (sp.get("tur") ?? "fatura") as "teklif" | "siparis" | "irsaliye" | "fatura";
        const l = await belgeListesi(tx, { yon, tur, durum: sp.get("durum") ?? undefined, arama: sp.get("q") ?? undefined, sayfaBoyutu: 500 });
        return {
          baslik: `${yon === "satis" ? "Satış" : "Alış"} — ${BELGE_TURLERI[tur] ?? "Belge"}`,
          modul: "satis",
          sutunlar: [
            { baslik: "Belge no", anahtar: "belgeNo" },
            { baslik: "Tarih", anahtar: "tarih", tip: "tarih" },
            { baslik: "Cari", anahtar: "cari", genislik: "*" },
            { baslik: "Durum", anahtar: "durumAd" },
            { baslik: "Vade", anahtar: "vadeTarihi", tip: "tarih" },
            { baslik: "Tutar", anahtar: "genelToplamKurus", tip: "para" },
          ],
          satirlar: l.satirlar.map((b) => ({ ...b, durumAd: BELGE_DURUMLARI[b.durum] })),
        };
      }
      case "stok-hareketleri": {
        const l = await stokHareketleriListesi(tx, { limit: 10000 });
        return {
          baslik: "Stok hareketleri",
          modul: "stok",
          sutunlar: [
            { baslik: "Tarih", anahtar: "tarih", tip: "tarih" },
            { baslik: "Ürün", anahtar: "urun", genislik: "*" },
            { baslik: "Depo", anahtar: "depo" },
            { baslik: "Tip", anahtar: "tip" },
            { baslik: "Miktar", anahtar: "miktar", tip: "miktar" },
            { baslik: "Açıklama", anahtar: "aciklama" },
          ],
          satirlar: l,
        };
      }
      case "kasa-hareketleri": {
        const id = sp.get("id");
        const l = await tx
          .select()
          .from(kasaHareketleri)
          .where(id ? eq(kasaHareketleri.hesapId, id) : undefined)
          .orderBy(desc(kasaHareketleri.tarih))
          .limit(10000);
        return {
          baslik: "Kasa hareketleri",
          modul: "kasa",
          sutunlar: [
            { baslik: "Tarih", anahtar: "tarih", tip: "tarih" },
            { baslik: "Kaynak", anahtar: "kaynakTip" },
            { baslik: "Açıklama", anahtar: "aciklama", genislik: "*" },
            { baslik: "Tutar", anahtar: "tutarKurus", tip: "para" },
          ],
          satirlar: l,
        };
      }
      case "yaslandirma": {
        const l = await yaslandirma(tx);
        return {
          baslik: "Alacak yaşlandırma",
          modul: "cari",
          sutunlar: [
            { baslik: "Cari", anahtar: "unvan", genislik: "*" },
            { baslik: "Vadesi gelmemiş", anahtar: "vadesiGelmemis", tip: "para" },
            { baslik: "0-30", anahtar: "g0_30", tip: "para" },
            { baslik: "31-60", anahtar: "g31_60", tip: "para" },
            { baslik: "61-90", anahtar: "g61_90", tip: "para" },
            { baslik: "90+", anahtar: "g90_ustu", tip: "para" },
            { baslik: "Toplam", anahtar: "toplam", tip: "para" },
          ],
          satirlar: l,
        };
      }
      case "cari-ekstre": {
        const id = sp.get("id") ?? "";
        const c = await cariGetir(tx, id);
        if (!c) return null;
        const l = await cariHareketListesi(tx, id);
        return {
          baslik: `Cari ekstre — ${c.unvan}`,
          modul: "cari",
          sutunlar: [
            { baslik: "Tarih", anahtar: "tarih", tip: "tarih" },
            { baslik: "Açıklama", anahtar: "aciklama", genislik: "*" },
            { baslik: "Vade", anahtar: "vadeTarihi", tip: "tarih" },
            { baslik: "Borç", anahtar: "borcKurus", tip: "para" },
            { baslik: "Alacak", anahtar: "alacakKurus", tip: "para" },
            { baslik: "Bakiye", anahtar: "bakiyeKurus", tip: "para" },
          ],
          satirlar: l,
        };
      }
      case "rapor": {
        const r = sp.get("rapor");
        if (r === "stok") {
          const s = await stokDegeriRaporu(tx);
          return {
            baslik: "Stok değeri raporu",
            modul: "raporlar",
            sutunlar: [
              { baslik: "Stok kodu", anahtar: "stokKodu" },
              { baslik: "Ürün", anahtar: "ad", genislik: "*" },
              { baslik: "Miktar", anahtar: "miktar", tip: "miktar" },
              { baslik: "Alış fiyatı", anahtar: "alisFiyatiKurus", tip: "para" },
              { baslik: "Değer", anahtar: "degerKurus", tip: "para" },
            ],
            satirlar: s.satirlar,
          };
        }
        const bugun = bugunIso();
        const bas = guvenliTarih(sp.get("bas"), `${bugun.slice(0, 8)}01`);
        const bit = guvenliTarih(sp.get("bit"), bugun);
        const grup = (["urun", "musteri", "gun"].includes(sp.get("grup") ?? "") ? sp.get("grup") : "urun") as "urun" | "musteri" | "gun";
        const l = await satisRaporu(tx, { baslangic: bas, bitis: bit }, grup);
        return {
          baslik: `Satış raporu (${grup === "urun" ? "ürün" : grup === "musteri" ? "müşteri" : "gün"} bazlı)`,
          altBaslik: `${bas} — ${bit}`,
          modul: "raporlar",
          sutunlar: [
            { baslik: grup === "gun" ? "Tarih" : grup === "urun" ? "Ürün" : "Müşteri", anahtar: "anahtar", genislik: "*" },
            { baslik: grup === "urun" ? "Miktar" : "Adet", anahtar: "miktar", tip: "miktar" },
            { baslik: "Tutar (KDV hariç)", anahtar: "tutarKurus", tip: "para" },
            { baslik: "KDV", anahtar: "kdvKurus", tip: "para" },
          ],
          satirlar: l,
        };
      }
      default:
        return null;
    }
  });

  if (!tablo) return NextResponse.json({ hata: "Liste bulunamadı" }, { status: 404 });
  if (!izinVar(k, tablo.modul, "disa_aktar")) {
    return NextResponse.json({ hata: "Dışa aktarma yetkiniz yok" }, { status: 403 });
  }
  const ad = `${liste}-${bugunIso()}`;
  if (bicim === "pdf") {
    const b = await tabloPdf({ baslik: tablo.baslik, altBaslik: tablo.altBaslik, firma: k.firma.ad, sutunlar: tablo.sutunlar, satirlar: tablo.satirlar });
    return dosya(b, `${ad}.pdf`);
  }
  const b = await tabloExcel({ baslik: tablo.baslik, sutunlar: tablo.sutunlar, satirlar: tablo.satirlar });
  return dosya(b, `${ad}.xlsx`);
}

function dosya(b: Buffer, ad: string) {
  const tur = ad.endsWith(".pdf") ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  return new NextResponse(new Uint8Array(b), {
    headers: {
      "content-type": tur,
      "content-disposition": `${ad.endsWith(".pdf") ? "inline" : "attachment"}; filename="${ad}"`,
      "cache-control": "private, no-store",
    },
  });
}
