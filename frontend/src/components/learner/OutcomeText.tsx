import { Check } from "lucide-react";
import styles from "@/components/learner/CoursePage.module.css";
import Icon from "@/components/ui/Icon";
import { outcomeBlocks } from "@/lib/outcome";

// Shows typed bullets as a real list, so screen readers announce how many points there are.
export default function OutcomeText({ text }: { text: string }) {
  return (
    <>
      {outcomeBlocks(text).map((block, i) =>
        block.kind === "text" ? (
          <p key={i} className={styles.outcomeText}>{block.text}</p>
        ) : (
          <ul key={i} className={styles.outcomeList} role="list">
            {block.items.map((item, j) => (
              <li key={j}>
                <Icon icon={Check} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        ),
      )}
    </>
  );
}
