"use client";
import { Accessibility, ClipboardList, FileUp, GraduationCap, Settings, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import Icon from "@/components/ui/Icon";

const ITEMS: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: "/admin", label: "Overview", icon: Settings },
  { href: "/admin/people", label: "People", icon: Users },
  { href: "/admin/enrolments", label: "Enrolments", icon: GraduationCap },
  { href: "/admin/import", label: "Import", icon: FileUp },
  { href: "/admin/reports", label: "Reports", icon: ClipboardList },
];
const AT = { href: "/admin/at", label: "Assistive technology totals", icon: Accessibility };

export default function AdminNav({ showAt }: { showAt: boolean }) {
  const pathname = usePathname();
  // Every admin address starts with /admin, so the overview needs an exact match.
  const isHere = (href: string) =>
    pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
  return (
    <nav aria-label="Admin pages" className={styles.nav}>
      <ul>
        {(showAt ? [...ITEMS, AT] : ITEMS).map((i) => (
          <li key={i.href}>
            <Link href={i.href} aria-current={isHere(i.href) ? "page" : undefined}>
              <Icon icon={i.icon} />
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
