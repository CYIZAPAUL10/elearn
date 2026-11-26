"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Editor } from "@tiptap/core";
import ErrorSummary from "@/components/ui/ErrorSummary";
import formStyles from "@/components/ui/Form.module.css";
import TextAreaField from "@/components/ui/TextAreaField";
import { checkVideoFile, saveVideoDetails, uploadVideo } from "@/lib/editor/upload";
import styles from "./Dialog.module.css";

type Props = {
  editor: Editor;
  open: boolean;
  onClose: () => void;
  courseId: string;
  csrfToken: string;
  onAnnounce: (text: string) => void;
};

export default function VideoDialog(props: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.open && !d.open) d.showModal();
    if (!props.open && d.open) d.close();
  }, [props.open]);
  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby="video-title" onClose={props.onClose}>
      {props.open ? <VideoForm {...props} close={() => ref.current?.close()} /> : null}
    </dialog>
  );
}

function VideoForm({ editor, courseId, csrfToken, onAnnounce, close }: Props & { close: () => void }) {
  const [errors, setErrors] = useState<Record<string, string[]> | undefined>();
  const [message, setMessage] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [visual, setVisual] = useState<"text_alternative" | "not_needed" | "">("");
  const summary = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (errors || message) summary.current?.focus();
  }, [errors, message]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file");
    const captionsFile = fd.get("captions");
    const transcript = String(fd.get("transcript") ?? "").trim();
    const description = String(fd.get("description") ?? "").trim();
    const next: Record<string, string[]> = {};

    if (!(file instanceof File) || file.size === 0) next.file = ["Choose a video file."];
    else {
      const problem = checkVideoFile(file);
      if (problem) next.file = [problem];
    }
    if (!(captionsFile instanceof File) || captionsFile.size === 0) {
      next.captions = ["Choose the caption file (.vtt)."];
    } else if (captionsFile.size > 500_000) {
      next.captions = ["The caption file is too large."];
    }
    if (transcript === "") next.transcript = ["Add the transcript of the video."];
    if (visual === "") next.visual = ["Say whether the video shows anything important that is not spoken."];
    if (visual === "text_alternative" && description === "") {
      next.description = ["Describe what the video shows that is not spoken."];
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      setMessage(undefined);
      return;
    }

    setErrors(undefined);
    setMessage(undefined);
    setBusy(true);
    onAnnounce("Uploading the video. This can take a while.");
    const captions = await (captionsFile as File).text();
    const up = await uploadVideo({ courseId, csrfToken, file: file as File });
    if (!up.ok) {
      setBusy(false);
      setMessage(up.message);
      onAnnounce("The video upload failed.");
      return;
    }
    onAnnounce("Video uploaded. Saving the captions and transcript.");
    const saved = await saveVideoDetails({
      courseId,
      assetId: up.assetId,
      csrfToken,
      details: {
        captions,
        transcript,
        audioDescription: visual as "text_alternative" | "not_needed",
        visualDescription: visual === "text_alternative" ? description : "",
      },
    });
    setBusy(false);
    if (!saved.ok) {
      setErrors(saved.fields);
      setMessage(saved.fields ? undefined : saved.message);
      onAnnounce("The captions or transcript were not accepted.");
      return;
    }
    close();
    editor.chain().focus().insertContent({ type: "video", attrs: { videoId: up.assetId } }).run();
    onAnnounce("Video inserted.");
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <h2 id="video-title">Insert a video</h2>
      <ErrorSummary
        ref={summary}
        errors={errors}
        message={message}
        fieldIds={{
          file: "video-file",
          captions: "video-captions",
          transcript: "video-transcript",
          visual: "video-visual-yes",
          description: "video-description",
        }}
      />

      <div className={formStyles.field}>
        <label htmlFor="video-file" className={formStyles.label}>Video file</label>
        <p className={formStyles.hint}>MP4, WebM or MOV, up to 200 MB. Large videos are slow on mobile data.</p>
        {errors?.file ? <p className={formStyles.error}><span>Error: </span>{errors.file[0]}</p> : null}
        <input id="video-file" name="file" type="file" accept="video/mp4,video/webm,video/quicktime" />
      </div>

      <div className={formStyles.field}>
        <label htmlFor="video-captions" className={formStyles.label}>Caption file (.vtt)</label>
        <p className={formStyles.hint}>Captions are required so deaf and hard of hearing learners can follow the video.</p>
        {errors?.captions ? <p className={formStyles.error}><span>Error: </span>{errors.captions[0]}</p> : null}
        <input id="video-captions" name="captions" type="file" accept=".vtt,text/vtt" />
      </div>

      <TextAreaField
        id="video-transcript"
        name="transcript"
        label="Transcript"
        hint="The full text of what is said, so people can read the video at their own pace."
        rows={6}
        error={errors?.transcript?.[0]}
      />

      <fieldset className={formStyles.fieldset}>
        <legend className={formStyles.label}>Does the video show anything important that is not spoken?</legend>
        {errors?.visual ? <p className={formStyles.error}><span>Error: </span>{errors.visual[0]}</p> : null}
        <div className={formStyles.check}>
          <input id="video-visual-yes" type="radio" name="visual" checked={visual === "text_alternative"}
            onChange={() => setVisual("text_alternative")} />
          <label htmlFor="video-visual-yes">Yes, and I will describe it</label>
        </div>
        <div className={formStyles.check}>
          <input id="video-visual-no" type="radio" name="visual" checked={visual === "not_needed"}
            onChange={() => setVisual("not_needed")} />
          <label htmlFor="video-visual-no">No, everything important is spoken</label>
        </div>
      </fieldset>

      {visual === "text_alternative" ? (
        <TextAreaField
          id="video-description"
          name="description"
          label="Description of what is shown"
          hint="Describe charts, demonstrations or anything else that blind learners would miss."
          rows={4}
          error={errors?.description?.[0] ?? errors?.visualDescription?.[0]}
        />
      ) : null}

      <div className={styles.actions}>
        <button type="submit" className={formStyles.button} aria-disabled={busy}>
          {busy ? "Uploading…" : "Insert video"}
        </button>
        <button type="button" className={formStyles.secondaryButton} onClick={close} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}