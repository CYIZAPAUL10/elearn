"use client";

import { useEffect, useRef } from "react";
import styles from "./Form.module.css";

export default function SuccessMessage({ message }: { message: string }) {
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <p ref={ref} tabIndex={-1} className={styles.success}>
      <span>Success: </span>
      {message}
    </p>
  );
}