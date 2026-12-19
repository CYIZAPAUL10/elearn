import { Accessibility, ClipboardList, FileUp, GraduationCap, Settings, Users, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import styles from "@/app/admin/admin.module.css";
import Icon from "@/components/ui/Icon";
const ICONS = {
  home: Settings,
  people: Users,
  enrol: GraduationCap,
  import: FileUp,
  reports: ClipboardList,
  at: Accessibility,
} satisfies Record<string, LucideIcon>;
export type AdminKind = keyof typeof ICONS;
// The page's one h1, in the same navy header as the course studio. The icon is decoration only.
export default function AdminHeader({
  kind,
  eyebrow = "Organisation admin",
  children,
}: {
  kind: AdminKind;
  eyebrow?: string;
  children: ReactNode;
}) {
  return (
    <header className={styles.hero}>
      <div>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 className={styles.heroTitle}>{children}</h1>
      </div>
      <Icon icon={ICONS[kind]} className={styles.heroIcon} />
    </header>
  );
}