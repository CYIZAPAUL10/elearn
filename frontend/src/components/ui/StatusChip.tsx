import { CircleCheck, CircleDashed, Clock } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Icon from "./Icon";
import styles from "./StatusChip.module.css";
type Tone = "done" | "progress" | "new";
const ICONS: Record<Tone, LucideIcon> = {
  done: CircleCheck,
  progress: Clock,
  new: CircleDashed,
};
/** Status as an icon plus words, so it never relies on colour alone. */
export default function StatusChip({
  tone,
  icon,
  children,
}: {
  tone: Tone;
  icon?: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <span className={`${styles.chip} ${styles[tone]}`}>
      <Icon icon={icon ?? ICONS[tone]} />
      <span>{children}</span>
    </span>
  );
}