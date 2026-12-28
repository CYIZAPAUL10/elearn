"use client";
import {
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Settings,
  SlidersHorizontal,
  SquarePen,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import styles from "./UserMenu.module.css";
function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]!.charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1]!.charAt(0) : "";
  return (first + last).toUpperCase();
}
/**
 * Account menu: a rounded avatar button that opens a card with the person's name and role,
 * links (course studio and admin only for people who may use them) and Sign out. It is a disclosure.
 * Enter or Space opens it, Escape closes it and returns focus to the button,
 * Tab past the last item (or clicking elsewhere) closes it.
 */
export function UserMenu({
  name,
  roleLabel,
  canStudio,
  isAdmin,
  signOutAction,
}: {
  name: string;
  roleLabel: string;
  canStudio: boolean;
  isAdmin: boolean;
  signOutAction: (formData: FormData) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const initials = initialsOf(name);
  const pathname = usePathname();
  const items: Array<{ href: string; label: string; icon: LucideIcon }> = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    ...(canStudio ? [{ href: "/studio", label: "Course studio", icon: SquarePen }] : []),
    ...(isAdmin ? [{ href: "/admin", label: "Admin", icon: Settings }] : []),
    { href: "/preferences", label: "Display settings", icon: SlidersHorizontal },
    { href: "/account", label: "Account", icon: UserRound },
  ];
  const isHere = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);
  return (
    <div
      className={styles.root}
      ref={rootRef}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (open && !rootRef.current?.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        ref={buttonRef}
        className={styles.button}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={styles.avatar} aria-hidden="true">{initials}</span>
        <span className="visually-hidden">My account</span>
        <Icon icon={ChevronDown} className={styles.chevron} />
      </button>
      <div id={panelId} className={styles.panel} hidden={!open}>
        <div className={styles.who}>
          <span className={`${styles.avatar} ${styles.avatarLarge}`} aria-hidden="true">{initials}</span>
          <div className={styles.whoText}>
            <p className={styles.name}>{name}</p>
            <p className={styles.role}>{roleLabel}</p>
          </div>
        </div>
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className={styles.item}
                aria-current={isHere(item.href) ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                <Icon icon={item.icon} />
                {item.label}
              </Link>
            </li>
          ))}
          <li>
            <form action={signOutAction}>
              <button type="submit" className={styles.item}>
                <Icon icon={LogOut} />
                Sign out
              </button>
            </form>
          </li>
        </ul>
      </div>
    </div>
  );
}
