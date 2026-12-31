"use client";
import { faMoon, faSun } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useState, useTransition } from "react";
import { setThemeAction } from "@/app/actions/preferences";
import type { Prefs } from "@/lib/prefs";
import SolidIcon from "./SolidIcon";
import styles from "./ThemeSwitch.module.css";
/** Quick light/dark switch for the header. High contrast is a deliberate choice, so it hides the switch. */
export function ThemeSwitch({ theme }: { theme: Prefs["theme"] }) {
  const [dark, setDark] = useState(theme === "dark");
  const [, startTransition] = useTransition();
  useEffect(() => {
    if (theme !== "system") {
      setDark(theme === "dark");
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setDark(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [theme]);
  if (theme === "high-contrast") return null;
  function toggle() {
    const next = dark ? "light" : "dark";
    setDark(next === "dark");
    document.documentElement.setAttribute("data-theme", next);
    startTransition(async () => {
      await setThemeAction(next);
    });
  }
  return (
    <button type="button" className={styles.button} aria-pressed={dark} onClick={toggle}>
      <SolidIcon icon={dark ? faSun : faMoon} size={20} />
      <span className="visually-hidden">Dark mode</span>
    </button>
  );
}