"use client";

import type { OutlineItem } from "@/lib/editor/outline";
import styles from "./Panels.module.css";

const KIND: Record<OutlineItem["kind"], string> = {
  heading: "Heading",
  table: "Table",
  link: "Link",
  image: "Image",
  video: "Video",
};

function nameOf(item: OutlineItem) {
  const kind = item.kind === "heading" ? `Heading ${item.level}` : KIND[item.kind];
  return `${kind}: ${item.label}`;
}

export default function OutlinePanel({ items, onGo }: { items: OutlineItem[]; onGo: (index: number) => void }) {
  return (
    <details className={styles.panel}>
      <summary>Outline ({items.length === 1 ? "1 item" : `${items.length} items`})</summary>
      {items.length === 0 ? (
        <p>Nothing to show yet. Headings, tables and links appear here as you add them.</p>
      ) : (
        <>
          <p>Press an item to move to it in the text.</p>
          <ul className={styles.list}>
            {items.map((item) => (
              <li
                key={item.id}
                className={`${styles.item} ${item.level === 3 ? styles.level3 : item.level === 4 ? styles.level4 : ""}`}
              >
                <button type="button" className={styles.goButton} onClick={() => onGo(item.index)}>
                  {nameOf(item)}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}