"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getEditorCsrfToken } from "@/app/actions/editor";
import formStyles from "@/components/ui/Form.module.css";
// On the course page: certificates on or off, and the way to the designer.
export default function CertificatePanel({ courseId }: { courseId: string }) {
  const url = `/api/courses/${courseId}/certificate`;
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(url, { credentials: "same-origin" });
        const data = (await res.json().catch(() => null)) as { enabled?: boolean } | null;
        if (alive && res.ok && typeof data?.enabled === "boolean") setEnabled(data.enabled);
      } catch {
        // The panel then stays on its loading text and the problem line explains below.
      }
    })();
    return () => {
      alive = false;
    };
  }, [url]);
  async function toggle() {
    if (busy || enabled === null) return;
    setBusy(true);
    setMessage("");
    setProblem("");
    const next = !enabled;
    const token = await getEditorCsrfToken();
    try {
      const res = token
        ? await fetch(`${url}/enabled`, {
            method: "PUT",
            credentials: "same-origin",
            headers: { "content-type": "application/json", "x-csrf-token": token },
            body: JSON.stringify({ enabled: next }),
          })
        : null;
      if (res?.ok) {
        setEnabled(next);
        setMessage(
          next
            ? "Certificates are on. Learners who already finished the course will receive theirs shortly."
            : "Certificates are off. No new certificates are given. Certificates already issued stay valid.",
        );
      } else {
        setProblem("The setting could not be changed. Please try again.");
      }
    } catch {
      setProblem("The setting could not be changed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <p>
        {enabled === null
          ? "Checking the certificate setting."
          : enabled
            ? "Learners who finish every required lesson and quiz get a certificate."
            : "This course does not give a certificate. Certificates already issued stay valid."}
      </p>
      <div className={formStyles.actions}>
        <button type="button" className={formStyles.button} onClick={() => void toggle()} disabled={busy || enabled === null}>
          {enabled ? "Turn certificates off" : "Turn certificates on"}
        </button>
        <Link className={formStyles.secondaryButton} href={`/studio/courses/${courseId}/certificate`}>
          Design the certificate
        </Link>
      </div>
      <p>
        <a href={`${url}/preview.pdf`}>Open a sample PDF of the saved design</a>
      </p>
      <p role="status">{message}</p>
      {problem ? (
        <p role="alert" className={formStyles.error}>
          <span>Error: </span>
          {problem}
        </p>
      ) : null}
    </div>
  );
}