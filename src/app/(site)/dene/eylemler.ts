"use server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { sistemIslemi } from "@/db";

export async function onizlemeGoruldu(kimlik:string) {
  const id=z.uuid().parse(kimlik);
  await sistemIslemi(tx=>tx.execute(sql`insert into erp.vitrin_donusum(id) values(${id}) on conflict do nothing`));
}
