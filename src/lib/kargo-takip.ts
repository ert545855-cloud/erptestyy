/** Elle girilen kargo firmaları için takip sayfası (müşteriye giden mesajda kullanılır) */
export function takipAdresi(firma: string | null | undefined, takipNo: string | null | undefined): string | null {
  if (!takipNo) return null;
  const f = (firma ?? "").toLocaleLowerCase("tr-TR");
  const n = encodeURIComponent(takipNo);
  if (f.includes("yurtiçi") || f.includes("yurtici")) return `https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=${n}`;
  if (f.includes("aras")) return `https://kargotakip.araskargo.com.tr/mainpage.aspx?code=${n}`;
  if (f.includes("mng")) return `https://www.mngkargo.com.tr/gonderi-takip/?takipNo=${n}`;
  if (f.includes("ptt")) return `https://gonderitakip.ptt.gov.tr/Track/Verify?q=${n}`;
  if (f.includes("sürat") || f.includes("surat")) return `https://suratkargo.com.tr/KargoTakip/?kargotakipno=${n}`;
  return null;
}

