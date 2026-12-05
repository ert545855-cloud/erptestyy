"use server";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { islem as sonucuAl, KullaniciHatasi } from "@/lib/islem";
import { z } from "zod";
import { islemIzni, kiraciIslemiYap } from "@/modules/kiraci/baglam";

export async function giderKaydet(fd: FormData) {
  return sonucuAl(async () => {
    const tutar = z
      .string()
      .regex(/^\d+(\.\d{1,2})?$/)
      .transform((n) => Math.round(Number(n) * 100))
      .pipe(z.number().int().max(2147483647));
    const g = z
      .object({ id: z.uuid(), kargo: tutar, komisyon: tutar })
      .parse(Object.fromEntries(fd));
    await kiraciIslemiYap("satis", "duzenle", async (tx, k) => {
      islemIzni(k, "raporlar", "goruntule");
      await tx.execute(
        sql`update erp.magaza_siparisleri set kargo_kurus=${g.kargo},komisyon_kurus=${g.komisyon} where belge_id=${g.id}`,
      );
    });
    revalidatePath("/f/[firma]/magaza/[arac]", "page");
  }, "Kaydedildi.");
}

export async function tasarimYayinla(veri: unknown) {
  const resim = z
    .string()
    .max(470000)
    .regex(/^(?:data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*|)$/);
  const tasarim = z.object({
    logo: resim,
    kapak: resim,
    koleksiyonlar: z.array(z.string().max(200)).max(500),
  });
  const { ad, aciklama, renk, ...g } = tasarim
    .extend({
      ad: z.string().trim().min(2).max(100),
      aciklama: z.string().trim().max(600),
      renk: z.string().regex(/^#[0-9a-f]{6}$/i),
    })
    .parse(veri);
  await kiraciIslemiYap("ayarlar", "duzenle", async (tx, k) => {
    islemIzni(k, "satis", "goruntule");
    await tx.execute(sql`insert into erp.magazalar(firma_id,ad,aciklama,renk,tasarim) values(${k.firma.id},${ad},${aciklama},${renk},${JSON.stringify(g)}::text::jsonb)
      on conflict(firma_id) do update set ad=excluded.ad,aciklama=excluded.aciklama,renk=excluded.renk,tasarim=excluded.tasarim`);
  });
  revalidatePath("/f/[firma]/magaza", "page");
  revalidatePath("/vitrin/[firma]", "page");
}

export async function fiyatKaydet(fd: FormData) {
  return sonucuAl(async () => {
    const g = z
      .object({
        id: z.uuid(),
        onceki: z.coerce.number().int().nonnegative(),
        hedef: z.coerce.number().int().min(0).max(99),
        fiyat: z.coerce.number().positive().max(21474836),
      })
      .parse(Object.fromEntries(fd));
    await kiraciIslemiYap("stok", "duzenle", async (tx, k) => {
      islemIzni(k, "satis", "duzenle");
      const rows = await tx.execute(
        sql`update erp.urunler set satis_fiyati_kurus=${Math.round(g.fiyat * 100)},updated_at=now() where id=${g.id} and satis_fiyati_kurus=${g.onceki} returning id`,
      );
      if (!rows.length)
        throw new KullaniciHatasi("Fiyat değişti. Sayfayı yenileyin.");
      await tx.execute(
        sql`update erp.magaza_urunleri set hedef=${g.hedef} where urun_id=${g.id}`,
      );
    });
    revalidatePath("/f/[firma]/magaza/[arac]", "page");
  }, "Kaydedildi.");
}

export async function iadeIsle(fd: FormData) {
  return sonucuAl(async () => {
    const belge = z.uuid().parse(fd.get("belge")),
      urun = z.uuid().parse(fd.get("urun"));
    const islem = z.enum(["al", "ret", "bitir"]).parse(fd.get("islem"));
    await kiraciIslemiYap("satis", "duzenle", async (tx, k) => {
      await tx.execute(
        sql`select id from erp.belgeler where id=${belge} for update`,
      );
      const [r] = await tx.execute<{
        durum: string;
        tur: string;
        miktar: number;
        ref: string | null;
        tavan: number;
        iptal: boolean;
      }>(sql`
      select i.durum,i.tur,i.miktar,l.tedarik_ref ref,b.durum='iptal' iptal,
      least(b.genel_toplam_kurus-coalesce((select sum(x.geri_kurus) from erp.magaza_iadeleri x where x.belge_id=b.id),0),
      coalesce(round(l.brut_kurus::numeric*i.miktar/l.miktar),b.genel_toplam_kurus)) tavan
      from erp.magaza_iadeleri i join erp.magaza_kalemleri l using(belge_id,urun_id) join erp.belgeler b on b.id=i.belge_id
      where i.belge_id=${belge} and i.urun_id=${urun} for update of i,b`);
      if (
        !r ||
        r.iptal ||
        r.durum !== (islem === "bitir" ? "Teslim alındı" : "talep")
      )
        return;
      const tutar =
        islem === "bitir" && r.tur === "iade"
          ? Math.round(
              z.coerce
                .number()
                .nonnegative()
                .max(21474836)
                .parse(fd.get("geri")) * 100,
            )
          : 0;
      if (tutar > Number(r.tavan))
        throw new KullaniciHatasi("Geri ödeme ürün tutarını aşıyor.");
      const stok = islem === "bitir" && fd.has("stok");
      if (stok) {
        islemIzni(k, "stok", "duzenle");
        if (r.ref)
          throw new KullaniciHatasi(
            "Tedarikçi deposuna iade edilen ürünün stoğu tedarikçiden güncellenir.",
          );
        await tx.execute(
          sql`update erp.magaza_urunleri set miktar=miktar+${r.miktar},kaynak_kalan=case when kaynak_kalan is not null then least(kaynak_stok,kaynak_kalan+${r.miktar}) end where urun_id=${urun}`,
        );
      }
      const durum =
        islem === "al"
          ? "Teslim alındı"
          : islem === "ret"
            ? "Reddedildi"
            : r.tur === "iade"
              ? "Geri ödeme kaydedildi"
              : "Değişim gönderildi";
      await tx.execute(
        sql`update erp.magaza_iadeleri set durum=${durum},geri_kurus=${tutar},stok_iade=${stok} where belge_id=${belge} and urun_id=${urun}`,
      );
    });
    revalidatePath("/f/[firma]/magaza/[arac]", "page");
  }, "Kaydedildi.");
}

export async function katalogAktar(fd: FormData) {
  const { katalogIncele, eslemeSemasi } = await import(
    "@/modules/magaza/tedarik/katalog-dosyasi"
  );
  const ad = z.string().trim().min(1).max(100).parse(fd.get("ad"));
  const uygula = fd.get("islem") === "uygula";
  const f = fd.get("dosya");
  if (!(f instanceof File) || !f.size || f.size > 900000)
    return {
      mesaj: "En fazla 900 KB boyutunda bir katalog seçin.",
      satirlar: [],
    };
  try {
    return await kiraciIslemiYap("stok", "duzenle", async (tx, k) => {
      islemIzni(k, "ayarlar", "duzenle");
      const esleme = eslemeSemasi.parse(Object.fromEntries(fd));
      const { gecerli: gelen, hatalar } = await katalogIncele(
        await f.text(),
        esleme,
      );
      let degisen = 0,
        ayni = 0;
      const satirlar: { kod: string; degisim: string }[] = [];
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${k.firma.id + "katalog"},0))`,
      );
      for (const r of gelen.sort((a, b) => a.kod.localeCompare(b.kod))) {
        let [u] = await tx.execute<{
          id: string;
          kaynak: string | null;
          kaynak_stok: number | null;
          kaynak_maliyet: number | null;
          tedarik_ref: string | null;
        }>(
          sql`select u.id,m.kaynak,m.kaynak_stok,m.kaynak_maliyet,m.tedarik_ref from erp.urunler u left join erp.magaza_urunleri m on m.urun_id=u.id where u.stok_kodu=${r.kod} and u.aktif and u.deleted_at is null`,
        );
        if (!u && fd.get("yenileriAc")==="on" && r.ad) {
          if (!uygula) { degisen++; satirlar.push({kod:r.kod,degisim:"Yeni taslak · "+r.ad}); continue; }
          const [yeni]=await tx.execute<{id:string}>(sql`insert into erp.urunler(firma_id,ad,stok_kodu,birim_id,kdv_orani_id,alis_fiyati_kurus)
            select ${k.firma.id},${r.ad},${r.kod},b.id,v.id,${r.maliyet} from
            (select id from erp.birimler where kisaltma='ADET' limit 1) b cross join
            (select id from erp.kdv_oranlari order by varsayilan desc limit 1) v returning id`);
          if (!yeni) throw new KullaniciHatasi("Adet birimi ve KDV oranı tanımlayın.");
          u={id:yeni.id,kaynak:null,kaynak_stok:null,kaynak_maliyet:null,tedarik_ref:null};
        }
        if (!u || u.tedarik_ref || (u.kaynak && u.kaynak !== ad)) {
          hatalar.push({
            kod: r.kod,
            fiyat: r.fiyat,
            stok: String(r.stok),
            neden: u
              ? "Başka tedarikçiyle eşleşmiş"
              : "ERP stok kodu bulunamadı",
          });
          satirlar.push({
            kod: r.kod,
            degisim: u
              ? "Başka tedarikçiyle eşleşmiş"
              : "ERP stok kodu bulunamadı",
          });
          continue;
        }
        if (u.kaynak_stok === r.stok && u.kaynak_maliyet === r.maliyet) {
          ayni++;
          if (uygula)
            await tx.execute(
              sql`update erp.magaza_urunleri set kaynak_tarih=now() where urun_id=${u.id} and kaynak=${ad}`,
            );
          continue;
        }
        degisen++;
        satirlar.push({
          kod: r.kod,
          degisim: `Stok ${u.kaynak_stok ?? "—"} → ${r.stok}, maliyet ${u.kaynak_maliyet === null ? "—" : u.kaynak_maliyet / 100} → ${r.maliyet / 100} ₺`,
        });
        if (uygula)
          await tx.execute(sql`insert into erp.magaza_urunleri(firma_id,urun_id,kaynak,kaynak_stok,kaynak_maliyet,kaynak_tarih,kaynak_kalan)
          values(${k.firma.id},${u.id},${ad},${r.stok},${r.maliyet},now(),${r.stok}) on conflict(firma_id,urun_id) do update set kaynak=excluded.kaynak,
          kaynak_kalan=greatest(0,excluded.kaynak_stok-coalesce(magaza_urunleri.kaynak_stok-magaza_urunleri.kaynak_kalan,0)),
          onceki_stok=magaza_urunleri.kaynak_stok,onceki_maliyet=magaza_urunleri.kaynak_maliyet,kaynak_stok=excluded.kaynak_stok,kaynak_maliyet=excluded.kaynak_maliyet,kaynak_tarih=now()
          where magaza_urunleri.tedarik_ref is null and (magaza_urunleri.kaynak is null or magaza_urunleri.kaynak=excluded.kaynak)`);
      }
      if (uygula)
        await tx.execute(
          sql`insert into erp.magaza_kaynaklari(firma_id,ad,esleme) values(${k.firma.id},${ad},${JSON.stringify(esleme)}::text::jsonb) on conflict(firma_id,ad) do update set esleme=excluded.esleme`,
        );
      return {
        mesaj: uygula
          ? degisen +
            " satır aktarıldı · " +
            ayni +
            " değişmedi · " +
            hatalar.length +
            " satır düzeltme bekliyor."
          : "Önizleme · " +
            degisen +
            " değişiklik · " +
            hatalar.length +
            " satır düzeltme bekliyor.",
        hatalar,
        esleme,
        satirlar,
      };
    });
  } catch (e) {
    return {
      mesaj:
        e instanceof z.ZodError
          ? "Alan eşlemesini ve kuru kontrol edin."
          : e instanceof Error && !("query" in e)
            ? e.message
            : "Aktarım başarısız.",
      satirlar: [],
    };
  }
}

export async function topluFiyat(istek: unknown) {
  return sonucuAl(async () => {
    const liste = z
      .array(
        z.object({
          id: z.uuid(),
          eski: z.number().int().nonnegative(),
          yeni: z.number().int().positive().max(2147483647),
        }),
      )
      .min(1)
      .max(5000)
      .parse(istek);
    await kiraciIslemiYap("stok", "duzenle", async (tx, k) => {
      islemIzni(k, "satis", "duzenle");
      const guncel =
        await tx.execute(sql`update erp.urunler u set satis_fiyati_kurus=f.yeni,updated_at=now()
    from jsonb_to_recordset(${JSON.stringify(liste)}::text::jsonb) as f(id uuid,eski int,yeni int)
    where u.id=f.id and u.satis_fiyati_kurus=f.eski and u.aktif and u.deleted_at is null returning u.id`);
      if (guncel.length !== liste.length)
        throw new KullaniciHatasi(
          "Ürün veya fiyat değişti. Sayfayı yenileyip önizlemeyi tekrar açın.",
        );
    });
    revalidatePath("/f/[firma]/magaza/[arac]", "page");
  }, "Fiyatlar güncellendi.");
}
