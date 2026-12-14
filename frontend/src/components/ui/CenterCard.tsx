import type { LucideIcon } from "lucide-react";
import Icon from "./Icon";
import styles from "./CenterCard.module.css";
export default function CenterCard({
  icon,
  title,
  children,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className={styles.wrap}>
      <div className={styles.card}>
        <span className={styles.plate}>
          <Icon icon={icon} />
        </span>
        <h1 className={styles.title}>{title}</h1>
        {children ? <div className={styles.body}>{children}</div> : null}
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </div>
  );
}