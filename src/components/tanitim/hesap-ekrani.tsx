import type { ReactNode } from "react";
import { Layers3, ShieldCheck, ArrowUpRight } from "lucide-react";
import styles from "./tanitim.module.css";

export function HesapEkrani({ baslik, aciklama, children, logo, alt }: {
  baslik: string; aciklama: string; children: ReactNode; logo?: ReactNode; alt?: ReactNode;
}) {
  return (
    <section className={styles.account}>
      <div className={styles.accountContent}>
        <div className={styles.authBrand}><Layers3 size={24} aria-hidden="true"/> <span>SwipeVerse</span><small>ERP</small></div>
        <div className={styles.authForm}>
          {logo}
          <h1>{baslik}</h1>
          <p className={styles.sub}>{aciklama}</p>
          {children}
          {alt && <div className={styles.accountFoot}>{alt}</div>}
        </div>
        <div className={styles.authFooter}><ShieldCheck size={16}/> Güvenli hesap erişimi</div>
      </div>
      <div className={styles.accountArt} aria-hidden="true">
        <div className={styles.editorialTop}><span>SWIPEVERSE / WORKSPACE</span><ArrowUpRight size={21}/></div>
        <div className={styles.orbitArt}><i/><i/><i/><i/><i/><i/><div className={styles.orbitCore}><Layers3 size={72} strokeWidth={1.1}/></div></div>
        <div className={styles.editorialCopy}><span>01 / BUSINESS, SIMPLIFIED</span><h2>İşinizin<br/>yeni merkezi.</h2><p>Operasyonlarınızı tek bir yerden yönetin.</p></div>
      </div>
    </section>
  );
}
