import { Captions, Keyboard, Type } from "lucide-react";
import Icon from "./Icon";
import styles from "./AuthShell.module.css";
/** Split layout for the sign-in family of pages: form card plus a brand panel. */
export default function AuthShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`page-wide ${styles.shell}`}>
      <div className={styles.card}>
        <h1>{title}</h1>
        {children}
      </div>
      <div className={styles.aside}>
        <p className={styles.eyebrow}>Rwanda Assistive Technology Access</p>
        <p className={styles.tagline}>Learning that works for everyone.</p>
        <p className={styles.lead}>
          Courses built so every learner can take part, with your own text size, colours and spacing.
        </p>
        <ul className={styles.points}>
          <li>
            <Icon icon={Type} />
            <span>Choose your own text size, font and colours</span>
          </li>
          <li>
            <Icon icon={Keyboard} />
            <span>Works with a keyboard and a screen reader</span>
          </li>
          <li>
            <Icon icon={Captions} />
            <span>Captions and transcripts for video lessons</span>
          </li>
        </ul>
      </div>
    </div>
  );
}