"use client";
import { ChevronDown, LogOut, SlidersHorizontal, UserRound } from "lucide-react";
import Link from "next/link";
import { useId, useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import styles from "./UserMenu.module.css";
/**
 * Account menu: a disclosure button that opens a short list of links and Sign out.
 * Enter or Space opens it, Escape closes it and returns focus to the button,
 * Tab past the last item (or clicking elsewhere) closes it.
 */
export function UserMenu({
  signOutAction,
}: {
  signOutAction: (formData: FormData) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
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
        <Icon icon={UserRound} />
        My account
        <Icon icon={ChevronDown} className={styles.chevron} />
      </button>
      <div id={panelId} className={styles.panel} hidden={!open}>
        <ul className={styles.list}>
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