"use client";
import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Icon from "./Icon";
import styles from "./PrimaryNav.module.css";
/**
 * On a small screen the links sit behind a Menu button (a disclosure). Until the page's scripts
 * have loaded the links stay visible, so nothing is ever hidden with no way to open it.
 * Escape closes the menu and returns focus to the button; following a link closes it.
 */
export function PrimaryNav({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  useEffect(() => {
    setReady(true);
  }, []);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);
  return (
    <div
      ref={rootRef}
      className={ready ? styles.ready : undefined}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a")) setOpen(false);
      }}
    >
      {ready ? (
        <button
          type="button"
          ref={buttonRef}
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
        >
          <Icon icon={open ? X : Menu} />
          Menu
        </button>
      ) : null}
      <div id={panelId} className={`${styles.panel}${ready && !open ? ` ${styles.closed}` : ""}`}>
        {children}
      </div>
    </div>
  );
}