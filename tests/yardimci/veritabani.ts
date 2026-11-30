import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import path from "node:path";

export const testDbVar = !!process.env.TEST_DATABASE_URL;

/** Test veritabanını sıfırlar ve tüm migration'ları uygular */
export async function veritabaniniHazirla() {
  const url = process.env.TEST_DATABASE_URL!;
  if (/supabase\.co|pooler\.supabase|prod/i.test(url)) throw new Error("TEST_DATABASE_URL üretim veritabanı gibi görünüyor; durduruldu.");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  await sql.unsafe(`drop schema if exists erp cascade; drop schema if exists drizzle cascade;`);
  await migrate(drizzle(sql), { migrationsFolder: path.resolve(__dirname, "../../drizzle"), migrationsSchema: "drizzle" });
  return sql;
}
