import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

/**
 * Migration'ları uygular. Supabase kullanıyorsanız DATABASE_URL_DIRECT
 * (5432, session/direct bağlantı) kullanın; transaction pooler (6543) DDL için uygun değildir.
 */
async function main() {
  const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL veya DATABASE_URL_DIRECT tanımlı değil");
  const client = postgres(url, { max: 1, onnotice: () => {} });
  const db = drizzle(client);
  console.log("Migration'lar uygulanıyor…");
  await migrate(db, { migrationsFolder: "./drizzle", migrationsSchema: "drizzle" });
  console.log("Tamamlandı.");
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
