"use client";

import { useEffect, useRef } from "react";
import ErrorSummary from "@/components/ui/ErrorSummary";

export default function PageNotice({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return <ErrorSummary ref={ref} message={message} fieldIds={{}} />;
}