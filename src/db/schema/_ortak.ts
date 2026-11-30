import { pgSchema, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Tüm ERP tabloları ayrı bir "erp" şemasında durur.
 * Böylece Supabase'in REST (PostgREST) ile dışarı açtığı "public" şemasından
 * tamamen ayrılır ve aynı veritabanındaki başka uygulamalarla çakışmaz.
 */
export const erp = pgSchema("erp");

export const id = () => uuid("id").primaryKey().defaultRandom();

export const zamanDamgalari = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const softDelete = {
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
};
