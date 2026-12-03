import type { ReactNode } from "react";
import { BarChart3, Boxes, ShieldCheck, Wallet, ArrowUpRight, Layers3 } from "lucide-react";
import styles from "./tanitim.module.css";

export function HesapEkrani({
  baslik,
  aciklama,
  children,
  logo,
  alt,
}: {
  baslik: string;
  aciklama: string;
  children: ReactNode;
  logo?: ReactNode;
  alt?: ReactNode;
}) {
  return (
    <section className={styles.account}>
      <div className={styles.accountArt} aria-hidden="true">
        <div className={styles.accountBrand}><Layers3 size={25} /> SwipeVerse <span>ERP</span></div>
        <div className={styles.accountPitch}>
          <span className={styles.accountEyebrow}>İŞLETMENİZİN DİJİTAL MERKEZİ</span>
          <h2>İşinizi yönetin.<br />Geleceğe odaklanın.</h2>
          <p>Satış, stok, finans ve operasyonlar tek bir çalışma alanında.</p>
        </div>
        <div className={styles.accountPreview}>
          <div className={styles.previewHead}><span>İşletme özeti</span><ArrowUpRight size={18}/></div>
          <div className={styles.previewChart}>{[32,48,39,65,52,78,67,92,80,100].map((h,i)=><i key={i} style={{height:h+"%"}} />)}</div>
          <div className={styles.previewModules}><span><BarChart3 size={18}/> Satış</span><span><Boxes size={18}/> Stok</span><span><Wallet size={18}/> Finans</span></div>
        </div>
        <div className={styles.accountSecurity}><ShieldCheck size={17}/> Güvenli çalışma alanı</div>
      </div>
      <div className={styles.accountContent}>
        <div className={styles.mobileBrand}><Layers3 size={23}/> SwipeVerse ERP</div>
        {logo}
        <h1>{baslik}</h1>
        <p className={styles.sub}>{aciklama}</p>
        {children}
        {alt && <div className={styles.accountFoot}>{alt}</div>}
      </div>
    </section>
  );
}
