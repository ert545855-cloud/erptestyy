export const metadata = { title: "KVKK Aydınlatma Metni" };

export default function Kvkk() {
  return (
    <article className="mx-auto max-w-3xl space-y-4 px-4 py-12 text-sm leading-7 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-semibold">
      <h1 className="text-2xl font-bold">KVKK Aydınlatma Metni</h1>
      <p className="rounded-md border border-warning/40 bg-warning/10 p-3">
        Bu metin bir şablondur. Yayına almadan önce şirketinizin bilgileriyle güncellenmeli ve bir hukukçu tarafından
        gözden geçirilmelidir. Sürüm: 2026-11
      </p>
      <h2>1. Veri sorumlusu</h2>
      <p>
        6698 sayılı Kişisel Verilerin Korunması Kanunu (&quot;KVKK&quot;) uyarınca, hizmete kayıt olan firmanın kullanıcılarına
        ait kişisel veriler bakımından veri sorumlusu SwipeVerse&apos;tür. Firmanın kendi müşterileri ve tedarikçilerine ait
        sisteme girdiği veriler bakımından veri sorumlusu ilgili firma, SwipeVerse ise veri işleyendir.
      </p>
      <h2>2. İşlenen veriler</h2>
      <p>Kimlik (ad soyad), iletişim (e-posta, telefon), müşteri işlem (fatura, ödeme), işlem güvenliği (IP adresi, oturum ve denetim kayıtları) verileri.</p>
      <h2>3. İşleme amaçları ve hukuki sebepler</h2>
      <p>
        Sözleşmenin kurulması ve ifası (KVKK m.5/2-c), hukuki yükümlülüklerin yerine getirilmesi (m.5/2-ç), meşru menfaat
        (m.5/2-f; bilgi güvenliği) ve açık rızanız (pazarlama iletişimi).
      </p>
      <h2>4. Aktarım</h2>
      <p>
        Veriler; barındırma (Hostinger/Supabase), e-posta gönderimi ve ödeme (iyzico) hizmet sağlayıcılarına, yalnızca
        hizmetin sunulması için gerekli ölçüde aktarılır. Yurt dışında bulunan altyapılar için KVKK m.9 kapsamındaki
        şartlar sağlanır.
      </p>
      <h2>5. Saklama ve imha</h2>
      <p>
        Veriler sözleşme süresince ve yasal saklama süreleri (VUK, TTK) boyunca saklanır. Hesap kapatma talebinde veriler
        dışa aktarmanıza sunulur, yasal süreler sonunda silinir veya anonimleştirilir. Silme işlemleri sistemde önce
        &quot;yumuşak silme&quot; olarak yapılır.
      </p>
      <h2>6. Haklarınız</h2>
      <p>
        KVKK m.11 kapsamındaki haklarınız için Ayarlar → KVKK ekranından verilerinizi dışa aktarabilir, hesap kapatma
        talebi oluşturabilir veya kvkk@alanadi.com adresine başvurabilirsiniz.
      </p>
    </article>
  );
}
