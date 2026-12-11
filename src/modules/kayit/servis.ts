import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { sistemIslemi, type Tx } from "@/db";
import {
  abonelikler,
  birimler,
  depolar,
  eklentiler,
  firmaAyarlari,
  firmaEklentileri,
  firmalar,
  hesaplar,
  kasaHesaplari,
  kdvOranlari,
  kullanicilar,
  kvkkOnaylari,
  paketler,
  rolIzinleri,
  roller,
  uyelikler,
} from "@/db/schema";
import { env } from "@/lib/env";
import { firmaAdresi } from "@/lib/adresler";
import { epostaKuyrugaEkle } from "@/modules/eposta/servis";
import { VARSAYILAN_ROLLER } from "@/modules/yetki/izinler";
import type { KayitGirdisi } from "./sema";

export class KayitHatasi extends Error {
  constructor(
    mesaj: string,
    public alan?: keyof KayitGirdisi,
  ) {
    super(mesaj);
    this.name = "KayitHatasi";
  }
}

export const KVKK_METIN_SURUMU = "2026-11";
export const DENEME_GUN = 14;

export async function altAlanAdiMusait(slug: string): Promise<boolean> {
  return sistemIslemi(async (tx) => {
    const [r] = await tx
      .select({ id: firmalar.id })
      .from(firmalar)
      .where(sql`lower(${firmalar.altAlanAdi}) = ${slug.toLowerCase()}`)
      .limit(1);
    return !r;
  });
}

/**
 * Kayıt + otomatik kurulum — TEK transaction:
 * firma, (yeni ya da mevcut) kullanıcı, sahip üyeliği, varsayılan roller/izinler,
 * varsayılan depo, KDV oranları (%1, %10, %20), birimler, kasa, 14 günlük deneme,
 * varsayılan eklentiler, KVKK onay kaydı ve hoş geldin e-postası (kuyruk).
 * Herhangi bir adım başarısız olursa hiçbir şey oluşmaz.
 */
export async function firmaKur(g: KayitGirdisi, meta: { ip: string | null }) {
  return sistemIslemi(async (tx) => {
    // 1) Alt alan adı (yarışa karşı benzersiz indeks de var)
    const [mevcutFirma] = await tx
      .select({ id: firmalar.id })
      .from(firmalar)
      .where(sql`lower(${firmalar.altAlanAdi}) = lower(${g.altAlanAdi})`)
      .limit(1);
    if (mevcutFirma) throw new KayitHatasi("Bu alt alan adı alınmış", "altAlanAdi");

    // 2) Kullanıcı: varsa (ör. birden çok firmaya hizmet veren muhasebeci) şifresiyle doğrula
    const kullaniciId = await kullaniciHazirla(tx, g);
    await tx.execute(sql`select set_config('app.kullanici_id', ${kullaniciId}, true), set_config('app.ip', ${meta.ip ?? ""}, true)`);

    // 3) Firma ve ayarlar
    const [firma] = await tx
      .insert(firmalar)
      .values({ ad: g.firmaAdi, altAlanAdi: g.altAlanAdi, eposta: g.eposta, telefon: g.telefon })
      .returning({ id: firmalar.id });
    const firmaId = firma!.id;

    // 4) Roller ve izinler
    const rolIdleri: Record<string, string> = {};
    for (const r of VARSAYILAN_ROLLER) {
      const [rol] = await tx
        .insert(roller)
        .values({ firmaId, kod: r.kod, ad: r.ad, aciklama: r.aciklama, sistemRolu: true })
        .returning({ id: roller.id });
      rolIdleri[r.kod] = rol!.id;
      await tx.insert(rolIzinleri).values(r.izinler.map(([modul, eylem]) => ({ firmaId, rolId: rol!.id, modul, eylem })));
    }
    await tx.insert(uyelikler).values({ firmaId, kullaniciId, rolId: rolIdleri.sahip! });

    // 5) Varsayılan depo, KDV, birimler, kasa
    const [depo] = await tx
      .insert(depolar)
      .values({ firmaId, kod: "MRK", ad: "Merkez Depo", varsayilan: true })
      .returning({ id: depolar.id });
    await tx.insert(firmaAyarlari).values({
      firmaId,
      varsayilanDepoId: depo!.id,
      tema: { hazirTema: "okyanus", varsayilanMod: "sistem", koseYaricapi: 10, yaziTipi: "sistem", yogunluk: "rahat" },
    });
    await tx.insert(kdvOranlari).values([
      { firmaId, ad: "%1", oran: 1 },
      { firmaId, ad: "%10", oran: 10 },
      { firmaId, ad: "%20", oran: 20, varsayilan: true },
    ]);
    await tx.insert(birimler).values([
      { firmaId, ad: "Adet", kisaltma: "ADET" },
      { firmaId, ad: "Kilogram", kisaltma: "KG", ondalikli: true },
      { firmaId, ad: "Litre", kisaltma: "LT", ondalikli: true },
      { firmaId, ad: "Metre", kisaltma: "M", ondalikli: true },
      { firmaId, ad: "Paket", kisaltma: "PK" },
    ]);
    if (g.taslak) {
      if (g.taslak.iz) await tx.execute(sql`insert into erp.vitrin_donusum(id,firma_id) values(${g.taslak.iz},${firmaId})
        on conflict(id) do update set firma_id=excluded.firma_id where vitrin_donusum.firma_id is null`);
      await tx.execute(sql`insert into erp.magazalar(firma_id,ad) values (${firmaId},${g.firmaAdi})`);
      await tx.execute(sql`insert into erp.urunler(firma_id,ad,stok_kodu,birim_id,kdv_orani_id,satis_fiyati_kurus,gorsel_url)
        select ${firmaId},${g.taslak.ad},'VIT-001',b.id,k.id,${g.taslak.kurus},${g.taslak.resim}
        from erp.birimler b cross join erp.kdv_oranlari k where b.firma_id=${firmaId} and k.firma_id=${firmaId}
        and b.kisaltma='ADET' and k.varsayilan`);
    }
    await tx.insert(kasaHesaplari).values({ firmaId, tip: "kasa", ad: "Merkez Kasa" });

    // 6) Abonelik: deneme yok. Firma ilk ödemeyi yapana kadar yalnız abonelik sayfasını görür, ödemeden sonra
    //    kurulum sihirbazında kullanacağı modülleri seçer. Faturalandırma kapalı kurulumda doğrudan aktif.
    const [pro] = await tx.select({ id: paketler.id }).from(paketler).where(eq(paketler.kod, "pro")).limit(1);
    if (!pro) throw new Error("Paketler tanımlı değil — migration'ları çalıştırın");
    if (g.davet) {
      const [davet] = await tx.execute(sql`update erp.tanitim_alicilari set kullanildi_at=now()
        where davet_token=${g.davet} and eposta=${g.eposta.toLowerCase()} and kullanildi_at is null returning 1`);
      if (!davet) throw new KayitHatasi("Davet kullanılmış veya e-posta adresinizle eşleşmiyor.", "eposta");
      await tx.insert(abonelikler).values({firmaId,paketId:pro.id,durum:"deneme",denemeBitis:sql`now()+interval '1 month'`});
    } else {
      await tx.insert(abonelikler).values({ firmaId, paketId: pro.id, durum: env().BILLING_ENABLED ? "odeme_bekliyor" : "aktif" });
    }

    // 7) Varsayılan açık eklentiler
    const acik = await tx.select({ kod: eklentiler.kod }).from(eklentiler).where(eq(eklentiler.varsayilanAcik, true));
    if (acik.length) await tx.insert(firmaEklentileri).values(acik.map((e) => ({ firmaId, eklentiKod: e.kod })));

    // 8) KVKK ve kullanım koşulları onay kaydı
    await tx.insert(kvkkOnaylari).values([
      { kullaniciId, firmaId, metinTipi: "kvkk_aydinlatma", metinSurumu: KVKK_METIN_SURUMU, ip: meta.ip },
      { kullaniciId, firmaId, metinTipi: "kullanim_kosullari", metinSurumu: KVKK_METIN_SURUMU, ip: meta.ip },
    ]);

    // 9) Hoş geldin e-postası (transaction başarılı olursa gönderilir)
    await epostaKuyrugaEkle(tx, {
      firmaId,
      alici: g.eposta,
      sablon: "hos_geldin",
      veri: { ad: g.adSoyad.split(" ")[0] ?? g.adSoyad, adres: firmaAdresi(g.altAlanAdi) },
    });

    return { firmaId, kullaniciId, slug: g.altAlanAdi };
  });
}

async function kullaniciHazirla(tx: Tx, g: KayitGirdisi): Promise<string> {
  const [mevcut] = await tx
    .select({ id: kullanicilar.id })
    .from(kullanicilar)
    .where(sql`lower(${kullanicilar.email}) = lower(${g.eposta})`)
    .limit(1);

  if (mevcut) {
    const [hesap] = await tx
      .select({ parola: hesaplar.password })
      .from(hesaplar)
      .where(and(eq(hesaplar.userId, mevcut.id), eq(hesaplar.providerId, "credential")))
      .limit(1);
    const dogru = hesap?.parola ? await verifyPassword({ hash: hesap.parola, password: g.sifre }) : false;
    if (!dogru) {
      throw new KayitHatasi(
        "Bu e-posta ile kayıtlı bir hesap var. Yeni firmayı bu hesaba bağlamak için mevcut şifrenizi girin.",
        "sifre",
      );
    }
    return mevcut.id;
  }

  const id = crypto.randomUUID();
  const superAdmin = env()
    .SUPER_ADMIN_EMAILS.split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .includes(g.eposta);
  await tx.insert(kullanicilar).values({
    id,
    name: g.adSoyad,
    email: g.eposta.toLowerCase(),
    telefon: g.telefon,
    emailVerified: false,
    superAdmin,
  });
  await tx.insert(hesaplar).values({
    id: crypto.randomUUID(),
    userId: id,
    accountId: id,
    providerId: "credential",
    password: await hashPassword(g.sifre),
  });
  return id;
}
