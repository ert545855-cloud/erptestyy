import { BelgeListesiSayfasi } from "../belge-listesi";

export const metadata = { title: "Alış belgeleri" };

export default async function Sayfa({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<Record<string, string>> }) {
  return <BelgeListesiSayfasi firma={(await params).firma} yon="alis" s={await searchParams} />;
}
