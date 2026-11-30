import "server-only";
import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const kuresel = globalThis as unknown as { __erpPg?: postgres.Sql; __erpDb?: Db };

function baglanti(): Db {
  if (kuresel.__erpDb) return kuresel.__erpDb;
  const client = postgres(env().DATABASE_URL, {
    max: Number(process.env.DB_POOL_MAX ?? 10),
    idle_timeout: 20,
    // Supabase transaction pooler (6543) hazır sorgu desteklemez
    prepare: false,
    onnotice: () => {},
  });
  const db = drizzle(client, { schema });
  kuresel.__erpPg = client;
  kuresel.__erpDb = db;
  return db;
}

export type KiraciBaglami = {
  firmaId: string;
  kullaniciId: string | null;
  ip?: string | null;
  kullaniciAjani?: string | null;
  /** Süper admin "görüntüleme modu" veya salt okunur hesap: DB seviyesinde yazma engellenir */
  saltOkunur?: boolean;
  adminGoruntuleme?: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Kiracı işlemi: TÜM firma verisi erişimleri bunun içinden yapılır.
 *  1) transaction açar
 *  2) RLS'i atlayamayan erp_app rolüne geçer (SET LOCAL ROLE)
 *  3) app.firma_id / app.kullanici_id bağlamını SET LOCAL ile ayarlar
 * Böylece sorguda firma filtresi unutulsa bile PostgreSQL başka firmanın
 * satırlarını asla döndürmez ve yazdırmaz.
 */
export async function kiraciIslemi<T>(b: KiraciBaglami, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID.test(b.firmaId)) throw new Error("Geçersiz firma kimliği");
  return baglanti().transaction(async (tx) => {
    await tx.execute(sql`set local role erp_app`);
    await tx.execute(sql`select
      set_config('app.firma_id', ${b.firmaId}, true),
      set_config('app.kullanici_id', ${b.kullaniciId ?? ""}, true),
      set_config('app.ip', ${b.ip ?? ""}, true),
      set_config('app.kullanici_ajani', ${(b.kullaniciAjani ?? "").slice(0, 300)}, true),
      set_config('app.salt_okunur', ${b.saltOkunur ? "1" : ""}, true),
      set_config('app.admin_goruntuleme', ${b.adminGoruntuleme ? "1" : ""}, true)`);
    return fn(tx);
  });
}

/**
 * Sistem işlemi: RLS DIŞINDA çalışır. YALNIZCA şu durumlar için:
 * kayıt/otomatik kurulum, kimlik doğrulama, alt alan adı → firma çözümleme,
 * iyzico webhook'ları, zamanlanmış işler, süper admin paneli.
 * Modül servislerinde (src/modules/*) KULLANILMAZ — bkz. tests/mimari.test.ts
 */
export async function sistemIslemi<T>(fn: (tx: Tx) => Promise<T>, kullaniciId?: string): Promise<T> {
  return baglanti().transaction(async (tx) => {
    if (kullaniciId) {
      await tx.execute(sql`select set_config('app.kullanici_id', ${kullaniciId}, true)`);
    }
    return fn(tx);
  });
}

/** Better Auth bağdaştırıcısı için ham bağlantı (yalnızca kimlik tabloları) */
export function authDb(): Db {
  return baglanti();
}

export { schema };
