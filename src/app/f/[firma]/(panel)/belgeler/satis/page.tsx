import { BelgeListesiSayfasi } from "../belge-listesi";

export const metadata = { title: "Satış belgeleri" };

export default async function Sayfa({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<Record<string, string>> }) {
  return <BelgeListesiSayfasi firma={(await params).firma} yon="satis" s={await searchParams} />;
}
