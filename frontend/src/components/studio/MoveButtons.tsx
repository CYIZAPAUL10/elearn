import { ArrowDown, ArrowUp } from "lucide-react";
import { moveAction } from "@/app/actions/studio";
import styles from "@/app/studio/studio.module.css";
import Icon from "@/components/ui/Icon";
export default function MoveButtons({
  kind,
  courseId,
  itemId,
  name,
  position,
  total,
}: {
  kind: "module" | "lesson";
  courseId: string;
  itemId: string;
  name: string;
  position: number;
  total: number;
}) {
  // The position is part of the button's name: after a move, the focused button
  // tells a screen reader user where the item now is.
  const context = ` ${name}, position ${position} of ${total}`;
  return (
    <form action={moveAction} className={styles.inline}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="itemId" value={itemId} />
      <button
        type="submit"
        name="direction"
        value="up"
        id={`move-up-${itemId}`}
        className={`${styles.smallButton} ${styles.moveButton}`}
        disabled={position === 1}
      >
        <Icon icon={ArrowUp} />
        Move up<span className="visually-hidden">{context}</span>
      </button>
      <button
        type="submit"
        name="direction"
        value="down"
        id={`move-down-${itemId}`}
        className={`${styles.smallButton} ${styles.moveButton}`}
        disabled={position === total}
      >
        <Icon icon={ArrowDown} />
        Move down<span className="visually-hidden">{context}</span>
      </button>
    </form>
  );
}