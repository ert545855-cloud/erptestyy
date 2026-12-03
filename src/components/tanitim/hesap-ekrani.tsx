import type { ReactNode } from "react";
import { Layers3, ShieldCheck, Sparkles } from "lucide-react";
import styles from "./tanitim.module.css";

export function HesapEkrani({ baslik, aciklama, children, logo, alt }: {
  baslik: string; aciklama: string; children: ReactNode; logo?: ReactNode; alt?: ReactNode;
}) {
  return (
    <section className={styles.nextAuth}>
      <div className={styles.nextAmbient} aria-hidden="true"><i/><i/><i/></div>
      <div className={styles.nextBrand}><Layers3 size={26}/><span>SwipeVerse</span><small>ERP</small></div>
      <div className={styles.nextIntro}>
        <div className={styles.nextPill}><Sparkles size={14}/> Yeni nesil çalışma alanı</div>
        <h2>İşiniz.<br/><em>Tek bir evrende.</em></h2>
        <p>Satıştan finansa, işletmenizin tüm dünyası bir arada.</p>
      </div>
      <div className={styles.nextCard}>
        {logo}
        <h1>{baslik}</h1>
        <p className={styles.nextSub}>{aciklama}</p>
        {children}
        {alt && <div className={styles.accountFoot}>{alt}</div>}
      </div>
      <div className={styles.nextFooter}><ShieldCheck size={15}/> Güvenli hesap erişimi <span>SwipeVerse ERP</span></div>
    </section>
  );
}
