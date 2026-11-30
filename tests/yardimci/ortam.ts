import "dotenv/config";

// Entegrasyon testleri ayrı bir veritabanında çalışır (TEST_DATABASE_URL).
// Bu veritabanının "erp" ve "drizzle" şemaları her test dosyasında sıfırlanır — ÜRETİM VERİTABANI VERMEYİN.
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.BETTER_AUTH_SECRET ??= "test-gizli-anahtar-test-gizli-anahtar-1234";
process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
process.env.APP_URL ??= "http://localhost:3000";
process.env.ROOT_DOMAIN ??= "localhost:3000";
process.env.TENANT_MODE ??= "path";
