import type { ReactNode } from "react";
import styles from "@/app/admin/admin.module.css";

/** The page's one h1, with the page's main action beside it when it has one. */
export default function AdminHeader({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <header className={styles.head}>
      <h1>{children}</h1>
      {action}
    </header>
  );
}
