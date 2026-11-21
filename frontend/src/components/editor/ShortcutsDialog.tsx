"use client";

import { useEffect, useRef } from "react";
import formStyles from "@/components/ui/Form.module.css";
import {
  NOT_AVAILABLE,
  TYPING_RULES,
  UNDO_AUTOMATIC_FORMATTING,
  describeShortcut,
  shortcutsByGroup,
  type Platform,
} from "@/lib/editor/shortcuts";
import styles from "./Dialog.module.css";

type Props = { open: boolean; onClose: () => void; platform: Platform };

// Everything shown here is read from shortcuts.ts, the same list that configures
// the editor, so this dialog cannot disagree with what really works.
// Mac key names are shown from that list but have not been tested on a Mac.
export default function ShortcutsDialog({ open, onClose, platform }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby="shortcuts-title" onClose={onClose}>
      <h2 id="shortcuts-title">Keyboard shortcuts</h2>
      <button type="button" className={formStyles.secondaryButton} onClick={() => ref.current?.close()}>
        Close
      </button>
      <p>
        Keys are shown for {platform === "mac" ? "a Mac" : "Windows"}. Press Esc to close this list.
      </p>

      {shortcutsByGroup().map(({ group, shortcuts }) => (
        <section key={group} aria-labelledby={`sc-${group}`}>
          <h3 id={`sc-${group}`}>{group}</h3>
          <ul className={styles.list}>
            {shortcuts.map((s) => (
              <li key={s.id}>{describeShortcut(s, platform)}</li>
            ))}
          </ul>
        </section>
      ))}

      <section aria-labelledby="sc-typing">
        <h3 id="sc-typing">Typing shortcuts</h3>
        <ul className={styles.list}>
          {TYPING_RULES.map((r) => (
            <li key={r.id}>
              Type {r.typed} to make {r.result}
            </li>
          ))}
        </ul>
        <p>{UNDO_AUTOMATIC_FORMATTING}</p>
      </section>

      <section aria-labelledby="sc-missing">
        <h3 id="sc-missing">Not available</h3>
        <ul className={styles.list}>
          {NOT_AVAILABLE.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </section>
    </dialog>
  );
}