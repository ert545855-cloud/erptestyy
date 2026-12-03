import type { ReactNode } from "react";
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
      <div className={styles.accountArt} aria-hidden="true" />
      <div className={styles.accountContent}>
        {logo}
        <h1>{baslik}</h1>
        <p className={styles.sub}>{aciklama}</p>
        {children}
        {alt && <div className={styles.accountFoot}>{alt}</div>}
      </div>
    </section>
  );
}
