import { Accessibility, Award, KeyRound, SlidersHorizontal, UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import Breadcrumb from "@/components/learner/Breadcrumb";
import Icon from "@/components/ui/Icon";
import { getAtProfile } from "@/lib/at.server";
import styles from "./Account.module.css";

type Item = { href: string; label: string; icon: LucideIcon };

/** The account pages share this frame: a small menu beside the content, the same on every page. */
export default async function AccountShell({
  current,
  title,
  showAt,
  children,
}: {
  current: string;
  title: string;
  /** Pass this when the page already knows whether the optional sharing is switched on. */
  showAt?: boolean;
  children: ReactNode;
}) {
  const at = showAt ?? (await getAtProfile()).ok;
  const items: Item[] = [
    { href: "/account", label: "Your account", icon: UserRound },
    { href: "/account/password", label: "Change your password", icon: KeyRound },
    { href: "/preferences", label: "Display settings", icon: SlidersHorizontal },
    { href: "/certificates", label: "Your certificates", icon: Award },
  ];
  if (at) {
    items.push({
      href: "/account/assistive-technology",
      label: "Share how you use assistive technology (optional)",
      icon: Accessibility,
    });
  }
  const crumbs = [
    { label: "Dashboard", href: "/dashboard" },
    ...(current === "/account" ? [] : [{ label: "Your account", href: "/account" }]),
    { label: title },
  ];
  return (
    <div className="page-wide">
      <Breadcrumb items={crumbs} />
      <h1 className={styles.title}>{title}</h1>
      <div className={styles.layout}>
        <nav className={styles.menu} aria-label="Account pages">
          <ul>
            {items.map((i) => (
              <li key={i.href}>
                <Link href={i.href} aria-current={i.href === current ? "page" : undefined}>
                  <Icon icon={i.icon} />
                  <span>{i.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.content}>{children}</div>
      </div>
    </div>
  );
}
