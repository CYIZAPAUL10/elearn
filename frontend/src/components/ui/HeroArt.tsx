import { Accessibility, Award, BookOpen, Captions, Ear, Eye, Keyboard, Type } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Icon from "./Icon";
import styles from "./HeroArt.module.css";
const TILES: Array<{ icon?: LucideIcon; tone: "amber" | "light" | "outline" | "empty" }> = [
  { icon: Type, tone: "amber" },
  { tone: "empty" },
  { icon: Keyboard, tone: "light" },
  { icon: Captions, tone: "light" },
  { icon: Accessibility, tone: "amber" },
  { icon: Ear, tone: "outline" },
  { icon: BookOpen, tone: "outline" },
  { icon: Eye, tone: "light" },
  { icon: Award, tone: "amber" },
];
/** Decorative mosaic for the home hero. Hidden from assistive technology. */
export default function HeroArt() {
  return (
    <div className={styles.art} aria-hidden="true">
      {TILES.map((t, i) => (
        <span key={i} className={`${styles.tile} ${styles[t.tone]}`}>
          {t.icon ? <Icon icon={t.icon} /> : null}
        </span>
      ))}
    </div>
  );
}