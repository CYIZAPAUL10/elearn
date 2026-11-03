"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import styles from "./Form.module.css";

// Shows a message that arrived through the URL, moves focus to it once, and
// removes the query string so a reload does not show it again.
export default function UrlNotice({ message }: { message: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    ref.current?.focus();
    window.history.replaceState(null, "", pathname);
  }, [pathname]);

  return (
    <p ref={ref} tabIndex={-1} className={styles.success}>
      <span>Success: </span>
      {message}
    </p>
  );
}