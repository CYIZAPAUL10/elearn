"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// After a move, puts focus back on the item's button (or its twin when the
// first one is disabled at the edge of the list), then cleans the address.
export default function FocusOnLoad({ targetIds }: { targetIds: string[] }) {
  const pathname = usePathname();
  const key = targetIds.join("|");

  useEffect(() => {
    for (const id of key.split("|")) {
      const el = document.getElementById(id) as HTMLButtonElement | null;
      if (el && !el.disabled) {
        el.focus();
        break;
      }
    }
    window.history.replaceState(null, "", pathname);
  }, [key, pathname]);

  return null;
}