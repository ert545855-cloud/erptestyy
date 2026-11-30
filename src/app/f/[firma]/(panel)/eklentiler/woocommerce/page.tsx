import { redirect } from "next/navigation";
import { tabanYol } from "@/modules/kiraci/baglam";

/** Eski adres: WooCommerce artık ortak satış kanalı sayfasında */
export default async function EskiWooCommerce({ params }: { params: Promise<{ firma: string }> }) {
  redirect(`${tabanYol((await params).firma)}/eklentiler/kanal/woocommerce`);
}
