"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Editor } from "@tiptap/core";
import ErrorSummary from "@/components/ui/ErrorSummary";
import formStyles from "@/components/ui/Form.module.css";
import { checkImageFile, uploadImage } from "@/lib/editor/upload";
import styles from "./Dialog.module.css";

type Props = {
  editor: Editor;
  open: boolean;
  onClose: () => void;
  courseId: string;
  csrfToken: string;
  onUploaded: (assetId: string, url: string) => void;
  onAnnounce: (text: string) => void;
};

export default function ImageDialog(props: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.open && !d.open) d.showModal();
    if (!props.open && d.open) d.close();
  }, [props.open]);
  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby="image-title" onClose={props.onClose}>
      {props.open ? <ImageForm {...props} close={() => ref.current?.close()} /> : null}
    </dialog>
  );
}

function ImageForm({ editor, courseId, csrfToken, onUploaded, onAnnounce, close }: Props & { close: () => void }) {
  const [errors, setErrors] = useState<Record<string, string[]> | undefined>();
  const [message, setMessage] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [decorative, setDecorative] = useState(false);
  const summary = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (errors || message) summary.current?.focus();
  }, [errors, message]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file");
    const alt = String(fd.get("alt") ?? "").trim();
    const next: Record<string, string[]> = {};

    if (!(file instanceof File) || file.size === 0) next.file = ["Choose an image file."];
    else {
      const problem = checkImageFile(file);
      if (problem) next.file = [problem];
    }
    if (!decorative && alt === "") {
      next.alt = ["Describe the image for people who cannot see it, or tick that it is decorative."];
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      setMessage(undefined);
      return;
    }

    setErrors(undefined);
    setMessage(undefined);
    setBusy(true);
    onAnnounce("Uploading the image.");
    const result = await uploadImage({ courseId, csrfToken, file: file as File });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      onAnnounce("The image upload failed.");
      return;
    }
    onUploaded(result.assetId, result.url);
    close();
    editor
      .chain()
      .focus()
      .insertContent({
        type: "image",
        attrs: { assetId: result.assetId, alt: decorative ? "" : alt, decorative, src: result.url },
      })
      .run();
    onAnnounce("Image inserted.");
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <h2 id="image-title">Insert an image</h2>
      <ErrorSummary ref={summary} errors={errors} message={message} fieldIds={{ file: "image-file", alt: "image-alt" }} />

      <div className={formStyles.field}>
        <label htmlFor="image-file" className={formStyles.label}>
          Image file
        </label>
        <p className={formStyles.hint}>JPG, PNG, WebP or GIF, up to 5 MB.</p>
        {errors?.file ? (
          <p className={formStyles.error}>
            <span>Error: </span>
            {errors.file[0]}
          </p>
        ) : null}
        <input id="image-file" name="file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" />
      </div>

      <div className={formStyles.field}>
        <label htmlFor="image-alt" className={formStyles.label}>
          Description of the image
        </label>
        <p className={formStyles.hint}>
          Say what the image shows and why it is there. Do not start with “image of”.
        </p>
        {errors?.alt ? (
          <p className={formStyles.error}>
            <span>Error: </span>
            {errors.alt[0]}
          </p>
        ) : null}
        <input
          id="image-alt"
          name="alt"
          type="text"
          className={formStyles.input}
          autoComplete="off"
          disabled={decorative}
          maxLength={500}
        />
      </div>

      <div className={formStyles.check}>
        <input
          id="image-decorative"
          type="checkbox"
          checked={decorative}
          onChange={(e) => setDecorative(e.target.checked)}
        />
        <label htmlFor="image-decorative">This image is only decoration and needs no description</label>
      </div>

      <div className={styles.actions}>
        <button type="submit" className={formStyles.button} aria-disabled={busy}>
          {busy ? "Uploading…" : "Insert image"}
        </button>
        <button type="button" className={formStyles.secondaryButton} onClick={close} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}