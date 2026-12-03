import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type postgres from "postgres";
import { testDbVar, veritabaniniHazirla } from "../yardimci/veritabani";
import { firmaKur } from "@/modules/kayit/servis";
import { siparisVer } from "@/app/vitrin/[firma]/siparis";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({}),
}));
describe.skipIf(!testDbVar)("mağaza siparişi", () => {
  let db: postgres.Sql;
  let urun: string;
  const slug = "magaza-test";
  beforeAll(async () => {
    db = await veritabaniniHazirla();
    const { firmaId } = await firmaKur(
      {
        firmaAdi: "Test mağazası",
        altAlanAdi: slug,
        adSoyad: "Test Kişi",
        eposta: "magaza@example.org",
        telefon: "05321234567",
        sifre: "Test12345",
        kvkk: true,
        kosullar: true,
      },
      { ip: null },
    );
    await db`update erp.abonelikler set durum='aktif',paket_id=(select id from erp.paketler where kod='pro') where firma_id=${firmaId}`;
    const [u] =
      await db`insert into erp.urunler(firma_id,ad,stok_kodu,birim_id,kdv_orani_id,satis_fiyati_kurus)
      select ${firmaId},'Keten çanta','TEST',b.id,k.id,18990 from erp.birimler b,erp.kdv_oranlari k
      where b.firma_id=${firmaId} and k.firma_id=${firmaId} and k.oran=20 limit 1 returning id`;
    urun = u!.id;
    await db`insert into erp.magazalar(firma_id,ad,yayinda) values(${firmaId},'Test',true)`;
    await db`insert into erp.magaza_urunleri(firma_id,urun_id,miktar,yayinda) values(${firmaId},${urun},2,true)`;
    await db`insert into erp.stok_hareketleri(firma_id,urun_id,depo_id,tip,miktar) select ${firmaId},${urun},id,'giris',2 from erp.depolar where firma_id=${firmaId} limit 1`;
  });
  afterAll(async () => {
    await db?.end();
  });
  it("tekrarlı ürün kalemlerini reddeder ve stok değiştirmez", async () => {
    const istek = {
      anahtar: crypto.randomUUID(),
      ad: "Ada Test",
      email: "ada@example.org",
      telefon: "05321234567",
      il: "İzmir",
      ilce: "Urla",
      posta_kodu: "35430",
      adres: "Test Mahallesi 12",
      yontem: "kapida",
      sepet: [
        { id: urun, miktar: 1, fiyat: 18990 },
        { id: urun, miktar: 1, fiyat: 18990 },
      ],
    };
    const sonuc = await siparisVer(slug, istek);
    expect(sonuc.ok).toBe(false);
    const [stok] = await db`select miktar from erp.magaza_urunleri where urun_id=${urun}`;
    expect(stok?.miktar).toBe(2);
    expect(await db`select belge_id from erp.magaza_siparisleri`).toHaveLength(0);
  });

  it("eşzamanlı tekrar tek belge ve e-posta üretir, stok aşımını reddeder", async () => {
    const istek = {
      anahtar: crypto.randomUUID(),
      ad: "Ada Test",
      email: "ada@example.org",
      telefon: "05321234567",
      il: "İzmir",
      ilce: "Urla",
      posta_kodu: "35430",
      adres: "Test Mahallesi 12",
      yontem: "kapida",
      sepet: [{ id: urun, miktar: 2, fiyat: 18990 }],
    };
    const [ilk, tekrar] = await Promise.all([
      siparisVer(slug, istek),
      siparisVer(slug, istek),
    ]);
    expect(ilk.ok).toBe(true);
    expect(tekrar).toEqual(ilk);
    expect(
      await siparisVer(slug, { ...istek, anahtar: crypto.randomUUID() }),
    ).toMatchObject({ ok: false });
    expect(await db`select miktar from erp.magaza_urunleri`).toMatchObject([
      { miktar: 0 },
    ]);
    expect(await db`select genel_toplam_kurus from erp.belgeler`).toMatchObject(
      [{ genel_toplam_kurus: 37980 }],
    );
    expect(
      await db`select id from erp.eposta_kuyrugu where sablon='magaza_siparisi'`,
    ).toHaveLength(1);
  });
});
