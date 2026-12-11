export const metadata = { title: "Kullanım Koşulları" };

export default function Kosullar() {
  return (
    <article className="mx-auto max-w-3xl space-y-4 px-4 py-12 text-sm leading-7 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-semibold">
      <h1 className="text-2xl font-bold">Kullanım Koşulları</h1>
      <p className="rounded-md border border-warning/40 bg-warning/10 p-3">
        Şablon metindir; yayına almadan önce hukuki inceleme gereklidir. Sürüm: 2026-11
      </p>
      <h2>1. Hizmet</h2>
      <p>Hizmet, aylık veya yıllık abonelikle sunulan bulut tabanlı bir ön muhasebe ve stok yönetim yazılımıdır.</p>
      <h2>2. Ödeme</h2>
      <p>Bir aylık deneme davetiyle açılan mağazalarda ilk ay ücretsizdir. Deneme için kart gerekmez. Ücretli abonelik başlatmak için paket seçimi ve ödeme gerekir. Standart hesap, paket seçilip ilk ödeme yapıldıktan sonra kullanıma açılır. Ödemeler iyzico üzerinden kayıtlı karttan otomatik tahsil edilir. Başarısız ödemede 7 gün ek süre tanınır; sonrasında hesap salt okunur moda geçer, veriler silinmez.</p>
      <h2>3. Veriler</h2>
      <p>Sisteme girdiğiniz veriler size aittir. Dilediğiniz zaman dışa aktarabilirsiniz. Hizmet, mali belgelerin yasal geçerliliği (e-fatura vb.) konusunda ayrıca entegrasyon gerektirir; PDF çıktılar bilgi amaçlıdır.</p>
      <h2>4. İptal</h2>
      <p>Aboneliğinizi Abonelik ekranından istediğiniz an iptal edebilirsiniz; mevcut dönem sonuna kadar kullanım devam eder.</p>
    </article>
  );
}
