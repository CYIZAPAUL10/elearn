"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getEditorCsrfToken } from "@/app/actions/editor";
import formStyles from "@/components/ui/Form.module.css";
import { checkImageFile, uploadImage } from "@/lib/editor/upload";
import styles from "./CoverImagePanel.module.css";
type Cover = { assetId: string; url: string } | null;
async function loadCover(courseId: string): Promise<Cover> {
  try {
    const res = await fetch(`/api/courses/${courseId}/cover`, { credentials: "same-origin" });
    if (!res.ok) return null;
    return ((await res.json()) as { cover?: Cover }).cover ?? null;
  } catch {
    return null;
  }
}
async function saveCover(courseId: string, assetId: string | null, token: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/courses/${courseId}/cover`, {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-csrf-token": token },
      body: JSON.stringify({ assetId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
// One picture for the course, shown on course cards and at the top of the course page.
// It is decoration: the title is always beside it, so it needs no description.
export default function CoverImagePanel({ courseId }: { courseId: string }) {
  const [cover, setCover] = useState<Cover | undefined>(undefined); // undefined while loading
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let alive = true;
    void loadCover(courseId).then((c) => {
      if (alive) setCover(c);
    });
    return () => {
      alive = false;
    };
  }, [courseId]);
  async function onUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setMessage("");
    setProblem("");
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setProblem("Choose a picture first.");
      return;
    }
    const bad = checkImageFile(file);
    if (bad) {
      setProblem(bad);
      return;
    }
    setBusy(true);
    setMessage("Uploading the picture. Please wait.");
    const token = await getEditorCsrfToken();
    if (!token) {
      setBusy(false);
      setMessage("");
      setProblem("Your session has ended. Sign in again.");
      return;
    }
    const up = await uploadImage({ courseId, csrfToken: token, file });
    if (!up.ok) {
      setBusy(false);
      setMessage("");
      setProblem(up.message);
      return;
    }
    const saved = await saveCover(courseId, up.assetId, token);
    if (!saved) {
      setBusy(false);
      setMessage("");
      setProblem("The picture was uploaded but could not be saved as the course picture. Please try again.");
      return;
    }
    setCover(await loadCover(courseId));
    if (fileRef.current) fileRef.current.value = "";
    setBusy(false);
    setMessage("The course picture was saved.");
  }
  async function onRemove() {
    if (busy) return;
    setMessage("");
    setProblem("");
    setBusy(true);
    const token = await getEditorCsrfToken();
    const ok = token ? await saveCover(courseId, null, token) : false;
    setBusy(false);
    if (ok) {
      setCover(null);
      setMessage("The course picture was removed. The course shows an icon instead.");
    } else {
      setProblem("The picture could not be removed. Please try again.");
    }
  }
  // eslint-disable-next-line @next/next/no-img-element
  const preview = cover ? <img className={styles.preview} src={cover.url} alt="" width={800} height={450} /> : null;
  return (
    <div>
      <p>
        {cover === undefined
          ? "Checking the course picture."
          : cover
            ? "This course has a picture. Learners see it on course cards and at the top of the course page."
            : "This course has no picture yet, so it shows an icon. Add one to make the course easier to recognise."}
      </p>
      {preview}
      <form onSubmit={onUpload} noValidate>
        <div className={formStyles.field}>
          <label htmlFor="cover-file" className={formStyles.label}>
            {cover ? "Replace the picture" : "Choose a picture"}
          </label>
          <p className={formStyles.hint} id="cover-hint">
            JPG, PNG, WebP or GIF, up to 5 MB. A wide picture works best: it is cropped to the shape shown above.
            The picture is decoration, so it needs no description.
          </p>
          <input
            id="cover-file"
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            aria-describedby="cover-hint"
          />
        </div>
        <div className={styles.actions}>
          <button type="submit" className={formStyles.button} disabled={busy}>
            {busy ? "Working…" : "Upload picture"}
          </button>
          {cover ? (
            <button type="button" className={formStyles.secondaryButton} onClick={() => void onRemove()} disabled={busy}>
              Remove the picture
            </button>
          ) : null}
        </div>
      </form>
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