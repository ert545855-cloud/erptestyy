import "server-only";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { sistemIslemi } from "@/db";
import { davetler, firmalar, hesaplar, kullanicilar, kvkkOnaylari, roller, uyelikler } from "@/db/schema";
import { sha256 } from "@/lib/sifreleme";
import { KayitHatasi, KVKK_METIN_SURUMU } from "./servis";

export async function davetBul(token: string) {
  return sistemIslemi(async (tx) => {
    const [d] = await tx
      .select({ id: davetler.id, eposta: davetler.eposta, firmaId: davetler.firmaId, rolId: davetler.rolId, firma: firmalar.ad, slug: firmalar.altAlanAdi, rol: roller.ad })
      .from(davetler)
      .innerJoin(firmalar, eq(firmalar.id, davetler.firmaId))
      .innerJoin(roller, eq(roller.id, davetler.rolId))
      .where(and(eq(davetler.tokenHash, sha256(token)), isNull(davetler.kabulAt), gt(davetler.sonGecerlilik, sql`now()`)));
    if (!d) return null;
    const [k] = await tx.select({ id: kullanicilar.id }).from(kullanicilar).where(sql`lower(${kullanicilar.email}) = ${d.eposta}`);
    return { ...d, hesapVar: !!k };
  });
}

/**
 * Daveti kabul eder. Oturum açık kullanıcı varsa onun hesabına bağlar (e-posta eşleşmeli);
 * yoksa yeni hesap oluşturur (ad + şifre).
 */
export async function davetKabul(p: {
  token: string;
  oturumKullanici?: { id: string; email: string } | null;
  yeniHesap?: { ad: string; sifre: string };
  ip: string | null;
}) {
  return sistemIslemi(async (tx) => {
    const [d] = await tx
      .select()
      .from(davetler)
      .where(and(eq(davetler.tokenHash, sha256(p.token)), isNull(davetler.kabulAt), gt(davetler.sonGecerlilik, sql`now()`)))
      .for("update");
    if (!d) throw new KayitHatasi("Davet geçersiz veya süresi dolmuş");

    let kullaniciId: string;
    if (p.oturumKullanici) {
      if (p.oturumKullanici.email.toLowerCase() !== d.eposta.toLowerCase()) {
        throw new KayitHatasi(`Bu davet ${d.eposta} adresine gönderildi. O hesapla giriş yapın.`);
      }
      kullaniciId = p.oturumKullanici.id;
    } else {
      const [var_] = await tx.select({ id: kullanicilar.id }).from(kullanicilar).where(sql`lower(${kullanicilar.email}) = ${d.eposta}`);
      if (var_) throw new KayitHatasi("Bu e-posta ile hesabınız var; önce giriş yapın.");
      if (!p.yeniHesap || p.yeniHesap.ad.trim().length < 3) throw new KayitHatasi("Ad soyad girin", "adSoyad");
      if (p.yeniHesap.sifre.length < 8 || !/\d/.test(p.yeniHesap.sifre)) throw new KayitHatasi("Şifre en az 8 karakter olmalı ve rakam içermeli", "sifre");
      kullaniciId = crypto.randomUUID();
      await tx.insert(kullanicilar).values({ id: kullaniciId, name: p.yeniHesap.ad.trim(), email: d.eposta, emailVerified: true });
      await tx.insert(hesaplar).values({
        id: crypto.randomUUID(),
        userId: kullaniciId,
        accountId: kullaniciId,
        providerId: "credential",
        password: await hashPassword(p.yeniHesap.sifre),
      });
      await tx.insert(kvkkOnaylari).values({ kullaniciId, firmaId: d.firmaId, metinTipi: "kvkk_aydinlatma", metinSurumu: KVKK_METIN_SURUMU, ip: p.ip });
    }
    await tx.execute(sql`select set_config('app.kullanici_id', ${kullaniciId}, true)`);
    await tx
      .insert(uyelikler)
      .values({ firmaId: d.firmaId, kullaniciId, rolId: d.rolId })
      .onConflictDoUpdate({ target: [uyelikler.firmaId, uyelikler.kullaniciId], set: { rolId: d.rolId, aktif: true } });
    await tx.update(davetler).set({ kabulAt: new Date() }).where(eq(davetler.id, d.id));
    const [f] = await tx.select({ slug: firmalar.altAlanAdi }).from(firmalar).where(eq(firmalar.id, d.firmaId));
    return { slug: f!.slug, eposta: d.eposta };
  });
}
