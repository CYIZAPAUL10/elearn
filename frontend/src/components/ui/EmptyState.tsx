import type { LucideIcon } from "lucide-react";
import Icon from "./Icon";
import styles from "./EmptyState.module.css";
export default function EmptyState({
  icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.box}>
      <span className={styles.plate}>
        <Icon icon={icon} />
      </span>
      <p className={styles.title}>{title}</p>
      <p className={styles.text}>{children}</p>
    </div>
  );
}