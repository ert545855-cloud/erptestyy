import type { ReactNode } from "react";
import { Layers3, ShieldCheck } from "lucide-react";
import styles from "./tanitim.module.css";

const photos = [
 ["photo-1580489944761-15a19d654956","photo-1500648767791-00dcc994a43e","photo-1521737711867-e3b97375f902"],
 ["photo-1534528741775-53994a69da69","photo-1556761175-b413da4baf72","photo-1506794778202-cbf6066d4bc1"],
 ["photo-1573496359142-b8d87734a5a2","photo-1522071820081-009f0129c71c","photo-1507003211169-0a1dd7228f2d"]
];
export function HesapEkrani({ baslik, aciklama, children, logo, alt }: {
 baslik:string; aciklama:string; children:ReactNode; logo?:ReactNode; alt?:ReactNode;
}) {
 return <section className={styles.bentoAuth}>
   <div className={styles.bentoVisual} aria-hidden="true">
     <div className={styles.bentoGallery}>{photos.map((column,i)=><div key={i} className={styles.bentoColumn}><div className={styles.bentoTrack}>{[...column,...column].map((photo,j)=><div key={j} className={styles.bentoPhoto} style={{backgroundImage:`url("https://images.unsplash.com/${photo}?auto=format&fit=crop&w=480&q=80")`}} />)}</div></div>)}</div>
     <div className={styles.bentoCaption}><span>SWIPEVERSE / WORKSPACE</span><h2>Birlikte daha<br/>ileri.</h2><p>İşletmenizin tüm dünyası, tek platformda.</p></div>
   </div>
   <div className={styles.bentoContent}>
     <div className={styles.bentoBrand}><Layers3 size={26}/> SwipeVerse <small>ERP</small></div>
     <div className={styles.bentoForm}>{logo}<h1>{baslik}</h1><p className={styles.sub}>{aciklama}</p>{children}{alt && <div className={styles.accountFoot}>{alt}</div>}</div>
     <div className={styles.bentoFooter}><ShieldCheck size={16}/> Güvenli hesap erişimi</div>
   </div>
 </section>;
}
