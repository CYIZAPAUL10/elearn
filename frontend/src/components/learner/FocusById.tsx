"use client";

import { useEffect } from "react";

// Moves focus to one element when the page loads. It leaves the address alone.
export default function FocusById({ id }: { id: string }) {
  useEffect(() => {
    document.getElementById(id)?.focus();
  }, [id]);
  return null;
}