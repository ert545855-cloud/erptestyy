// Üretim konteynerinde (tsx olmadan) migration çalıştırıcı
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL tanımlı değil");
  process.exit(1);
}
if (process.env.SKIP_MIGRATIONS === "true") {
  console.log("SKIP_MIGRATIONS=true — migration atlandı");
  process.exit(0);
}
const client = postgres(url, { max: 1, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder: "./drizzle", migrationsSchema: "drizzle" });
  console.log("Migration'lar güncel.");
} catch (e) {
  console.error("Migration hatası:", e);
  process.exit(1);
} finally {
  await client.end();
}
