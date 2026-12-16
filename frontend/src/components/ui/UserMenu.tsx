"use client";
import { ChevronDown, LayoutDashboard, LogOut, SlidersHorizontal, UserRound } from "lucide-react";
import Link from "next/link";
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
 * Account menu: a round avatar button that opens a card with the person's name and role,
 * a few links and Sign out. It is a disclosure.
 * Enter or Space opens it, Escape closes it and returns focus to the button,
 * Tab past the last item (or clicking elsewhere) closes it.
 */
export function UserMenu({
  name,
  roleLabel,
  signOutAction,
}: {
  name: string;
  roleLabel: string;
  signOutAction: (formData: FormData) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const initials = initialsOf(name);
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
          <li>
            <Link href="/dashboard" className={styles.item} onClick={() => setOpen(false)}>
              <Icon icon={LayoutDashboard} />
              Dashboard
            </Link>
          </li>
          <li>
            <Link href="/preferences" className={styles.item} onClick={() => setOpen(false)}>
              <Icon icon={SlidersHorizontal} />
              Display settings
            </Link>
          </li>
          <li>
            <Link href="/account" className={styles.item} onClick={() => setOpen(false)}>
              <Icon icon={UserRound} />
              Account
            </Link>
          </li>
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