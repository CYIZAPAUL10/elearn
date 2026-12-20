"use client";
import { Share2 } from "lucide-react";
import { useState } from "react";
import Icon from "@/components/ui/Icon";
import styles from "./ShareButton.module.css";
// Opens the device's share sheet when there is one; otherwise copies the address of this page.
export default function ShareButton({ title }: { title: string }) {
  const [message, setMessage] = useState("");
  async function share() {
    const url = `${window.location.origin}${window.location.pathname}`;
    setMessage("");
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setMessage("Link copied. You can paste it into a message or an email.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setMessage("The link could not be copied. Copy the address from your browser instead.");
    }
  }
  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.button} onClick={() => void share()}>
        <Icon icon={Share2} />
        Share this course
      </button>
      <p role="status" className={styles.note}>
        {message}
      </p>
    </div>
  );
}