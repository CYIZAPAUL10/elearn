import type { LucideIcon } from "lucide-react";
import styles from "./Icon.module.css";
/**
 * Decorative icon. Always put a visible text label next to it:
 * the icon is hidden from screen readers and never carries meaning alone.
 */
export default function Icon({
  icon: Glyph,
  className,
  before,
}: {
  icon: LucideIcon;
  className?: string;
  /** adds a small gap after the icon when it sits inline in a line of text */
  before?: boolean;
}) {
  return (
    <Glyph
      size="1.25em"
      strokeWidth={2.25}
      aria-hidden="true"
      focusable="false"
      className={`${styles.icon} ${before ? styles.before : ""} ${className ?? ""}`}
    />
  );
}