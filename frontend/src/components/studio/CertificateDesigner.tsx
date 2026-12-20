"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import CertificateView from "@/components/learner/CertificateView";
import formStyles from "@/components/ui/Form.module.css";
import {
  ACCENT_LABEL,
  DEFAULT_DESIGN,
  LAYOUT_LABEL,
  MAX_LOGOS,
  MAX_SIGNERS,
  type Accent,
  type CertificateDesign,
  type DesignImages,
  type Layout,
} from "@/lib/certificate-design";
import { checkImageFile, uploadImage } from "@/lib/editor/upload";
import styles from "./CertificateDesigner.module.css";
type Props = { courseId: string; courseTitle: string; organizationName: string; csrfToken: string };
const ACCENTS = Object.keys(ACCENT_LABEL) as Accent[];
const LAYOUTS = Object.keys(LAYOUT_LABEL) as Layout[];
function PictureField(p: {
  id: string;
  label: string;
  hint: string;
  url: string | null;
  hasPicture: boolean;
  busy: boolean;
  removeLabel: string;
  onPick: (file: File) => void;
  onRemove?: () => void;
}) {
  return (
    <div className={formStyles.field}>
      <label htmlFor={p.id} className={formStyles.label}>
        {p.label}
      </label>
      <p id={`${p.id}-hint`} className={formStyles.hint}>
        {p.hint}
      </p>
      {p.url ? <img className={styles.thumb} src={p.url} alt="" /> : null}
      {p.hasPicture && !p.url ? <p>A picture is chosen. Its preview is not available.</p> : null}
      <input
        id={p.id}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        aria-describedby={`${p.id}-hint`}
        disabled={p.busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) p.onPick(file);
          e.target.value = "";
        }}
      />
      {p.hasPicture && p.onRemove ? (
        <p>
          <button type="button" className={formStyles.secondaryButton} onClick={p.onRemove} disabled={p.busy}>
            {p.removeLabel}
          </button>
        </p>
      ) : null}
    </div>
  );
}
export default function CertificateDesigner({ courseId, courseTitle, organizationName, csrfToken }: Props) {
  const url = `/api/courses/${courseId}/certificate`;
  const [phase, setPhase] = useState<"loading" | "failed" | "ready">("loading");
  const [enabled, setEnabled] = useState(true);
  const [draft, setDraft] = useState<CertificateDesign>(DEFAULT_DESIGN);
  const [saved, setSaved] = useState(JSON.stringify(DEFAULT_DESIGN));
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [issuedAt] = useState(() => new Date().toISOString());
  const summaryRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [d, m] = await Promise.all([
          fetch(url, { credentials: "same-origin" }),
          fetch(`/api/courses/${courseId}/media/images`, { credentials: "same-origin" }),
        ]);
        const data = (await d.json().catch(() => null)) as { enabled?: boolean; design?: CertificateDesign } | null;
        const imgs = (await m.json().catch(() => null)) as { images?: Record<string, string> } | null;
        if (!alive) return;
        if (!d.ok || !data?.design) return setPhase("failed");
        setDraft(data.design);
        setSaved(JSON.stringify(data.design));
        setEnabled(data.enabled !== false);
        setThumbs(imgs?.images ?? {});
        setPhase("ready");
      } catch {
        if (alive) setPhase("failed");
      }
    })();
    return () => {
      alive = false;
    };
  }, [url, courseId]);
  useEffect(() => {
    if (focusId) {
      document.getElementById(focusId)?.focus();
      setFocusId(null);
    }
  }, [focusId]);
  useEffect(() => {
    if (problems.length > 0) summaryRef.current?.focus();
  }, [problems]);
  const set = <K extends keyof CertificateDesign>(key: K, value: CertificateDesign[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const patchSigner = (i: number, change: Partial<CertificateDesign["signers"][number]>) =>
    setDraft((d) => ({ ...d, signers: d.signers.map((s, si) => (si === i ? { ...s, ...change } : s)) }));
  async function uploadPicture(file: File): Promise<string | null> {
    const bad = checkImageFile(file);
    if (bad) {
      setProblems([bad]);
      return null;
    }
    setBusy(true);
    setProblems([]);
    setStatus("Uploading the picture. Please wait.");
    const up = await uploadImage({ courseId, csrfToken, file });
    if (!up.ok) {
      setBusy(false);
      setStatus("");
      setProblems([up.message]);
      return null;
    }
    try {
      const r = await fetch(`/api/courses/${courseId}/media/images`, { credentials: "same-origin" });
      const d = (await r.json().catch(() => null)) as { images?: Record<string, string> } | null;
      if (d?.images) setThumbs(d.images);
    } catch {
      // The picture is saved; only its preview is missing.
    }
    setBusy(false);
    setStatus("The picture was uploaded. Save the design to keep it.");
    return up.assetId;
  }
  async function save() {
    setBusy(true);
    setProblems([]);
    setStatus("Saving the design.");
    try {
      const res = await fetch(`${url}/design`, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify(draft),
      });
      const data = (await res.json().catch(() => null)) as
        | { design?: CertificateDesign; problems?: string[]; message?: string }
        | null;
      if (res.ok && data?.design) {
        setDraft(data.design);
        setSaved(JSON.stringify(data.design));
        setStatus("The design was saved. New certificates use it. Certificates already issued keep the design they had.");
      } else {
        setStatus("");
        setProblems(
          data?.problems && data.problems.length > 0
            ? data.problems
            : [data?.message ?? "The design could not be saved. Please try again."],
        );
      }
    } catch {
      setStatus("");
      setProblems(["The design could not be saved. Check your connection and try again."]);
    } finally {
      setBusy(false);
    }
  }
  if (phase === "loading") return <p role="status">Loading the certificate design.</p>;
  if (phase === "failed") return <p role="alert">The certificate design could not be loaded. Reload the page to try again.</p>;
  const dirty = JSON.stringify(draft) !== saved;
  const images: DesignImages = {
    background: draft.backgroundAssetId ? (thumbs[draft.backgroundAssetId] ?? null) : null,
    logos: draft.logos.map((l) => thumbs[l.assetId] ?? null),
    signatures: draft.signers.map((s) => (s.signatureAssetId ? (thumbs[s.signatureAssetId] ?? null) : null)),
    stamps: draft.signers.map((s) => (s.stampAssetId ? (thumbs[s.stampAssetId] ?? null) : null)),
  };
  return (
    <>
      {!enabled ? (
        <p className={styles.dirty}>
          Certificates are switched off for this course, so none are given. You can still prepare the design.
        </p>
      ) : null}
      <p>
        <a href="#preview">Jump to the preview</a>
      </p>
      <p role="status" aria-live="polite">
        {status}
      </p>
      {problems.length > 0 ? (
        <div ref={summaryRef} tabIndex={-1} className={styles.summary}>
          <h2>{problems.length === 1 ? "There is 1 problem" : `There are ${problems.length} problems`}</h2>
          <ul>
            {problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className={styles.layout}>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <section aria-labelledby="look-heading" className={styles.panel}>
            <h2 id="look-heading">Look</h2>
            <fieldset className={formStyles.fieldset}>
              <legend>Layout</legend>
              <div className={styles.choices}>
                {LAYOUTS.map((l) => (
                  <div key={l} className={formStyles.check}>
                    <input
                      type="radio"
                      id={`layout-${l}`}
                      name="layout"
                      checked={draft.layout === l}
                      onChange={() => set("layout", l)}
                    />
                    <label htmlFor={`layout-${l}`}>{LAYOUT_LABEL[l]}</label>
                  </div>
                ))}
              </div>
            </fieldset>
            <fieldset className={formStyles.fieldset}>
              <legend>Colour</legend>
              <div className={styles.choices}>
                {ACCENTS.map((a) => (
                  <div key={a} className={formStyles.check}>
                    <input
                      type="radio"
                      id={`accent-${a}`}
                      name="accent"
                      checked={draft.accent === a}
                      onChange={() => set("accent", a)}
                    />
                    <span className={styles.swatch} data-accent={a} aria-hidden="true" />
                    <label htmlFor={`accent-${a}`}>{ACCENT_LABEL[a]}</label>
                  </div>
                ))}
              </div>
            </fieldset>
            <PictureField
              id="background-file"
              label="Background picture (optional)"
              hint="JPG, PNG, WebP or GIF, up to 5 MB. A wide picture works best. It shows behind all the text, so choose a light or plain picture that keeps the text easy to read. It is decoration and needs no description."
              url={images.background}
              hasPicture={draft.backgroundAssetId !== null}
              busy={busy}
              removeLabel="Remove the background picture"
              onPick={(file) =>
                void uploadPicture(file).then((id) => {
                  if (id) set("backgroundAssetId", id);
                })
              }
              onRemove={() => {
                set("backgroundAssetId", null);
                setStatus("The background picture was removed. Save the design to keep this.");
                setFocusId("background-file");
              }}
            />
          </section>
          <section aria-labelledby="words-heading" className={styles.panel}>
            <h2 id="words-heading">Wording</h2>
            <div className={formStyles.field}>
              <label htmlFor="cert-title" className={formStyles.label}>
                Title
              </label>
              <input
                id="cert-title"
                className={formStyles.input}
                value={draft.title}
                maxLength={80}
                onChange={(e) => set("title", e.target.value)}
              />
            </div>
            <div className={formStyles.field}>
              <label htmlFor="cert-intro" className={formStyles.label}>
                Line before the person&apos;s name
              </label>
              <input
                id="cert-intro"
                className={formStyles.input}
                value={draft.intro}
                maxLength={120}
                onChange={(e) => set("intro", e.target.value)}
              />
            </div>
            <div className={formStyles.field}>
              <label htmlFor="cert-body" className={formStyles.label}>
                Line before the course name
              </label>
              <input
                id="cert-body"
                className={formStyles.input}
                value={draft.body}
                maxLength={120}
                onChange={(e) => set("body", e.target.value)}
              />
            </div>
            <div className={formStyles.field}>
              <label htmlFor="cert-course" className={formStyles.label}>
                Course name on the certificate (optional)
              </label>
              <p id="cert-course-hint" className={formStyles.hint}>
                Leave this empty to use the course title: {courseTitle}.
              </p>
              <input
                id="cert-course"
                className={formStyles.input}
                aria-describedby="cert-course-hint"
                value={draft.courseTitle ?? ""}
                maxLength={120}
                onChange={(e) => set("courseTitle", e.target.value)}
              />
            </div>          </section>
          <section aria-labelledby="logos-heading" className={styles.panel}>
            <h2 id="logos-heading">Partner logos</h2>
            <p>Up to {MAX_LOGOS} logos, shown in a row at the top. Each needs a short description for people who cannot see it.</p>
            <ul className={styles.list}>
              {draft.logos.map((l, i) => (
                <li key={i} className={styles.item}>
                  <p className={styles.itemTitle}>Logo {i + 1}</p>
                  {images.logos[i] ? <img className={styles.thumb} src={images.logos[i]!} alt="" /> : null}
                  <div className={formStyles.field}>
                    <label htmlFor={`logo-alt-${i}`} className={formStyles.label}>
                      Description of logo {i + 1}, for example &ldquo;Logo of Example Partner&rdquo;
                    </label>
                    <input
                      id={`logo-alt-${i}`}
                      className={formStyles.input}
                      value={l.alt}
                      maxLength={120}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          logos: d.logos.map((x, xi) => (xi === i ? { ...x, alt: e.target.value } : x)),
                        }))
                      }
                    />
                  </div>
                  <button
                    type="button"
                    className={formStyles.secondaryButton}
                    onClick={() => {
                      setDraft((d) => ({ ...d, logos: d.logos.filter((_, xi) => xi !== i) }));
                      setStatus(`Logo ${i + 1} was removed. Save the design to keep this.`);
                      setFocusId("add-logo");
                    }}
                  >
                    Remove<span className="visually-hidden"> logo {i + 1}</span>
                  </button>
                </li>
              ))}
            </ul>
            {draft.logos.length < MAX_LOGOS ? (
              <PictureField
                id="add-logo"
                label="Add a logo"
                hint="JPG, PNG, WebP or GIF, up to 5 MB. A PNG with a transparent background looks best."
                url={null}
                hasPicture={false}
                busy={busy}
                removeLabel=""
                onPick={(file) =>
                  void uploadPicture(file).then((id) => {
                    if (!id) return;
                    const n = draft.logos.length;
                    setDraft((d) => ({ ...d, logos: [...d.logos, { assetId: id, alt: "" }] }));
                    setStatus(`Logo ${n + 1} was added. Describe it in the box below its picture.`);
                    setFocusId(`logo-alt-${n}`);
                  })
                }
              />
            ) : (
              <p>You have added the most logos allowed.</p>
            )}
          </section>
          <section aria-labelledby="signers-heading" className={styles.panel}>
            <h2 id="signers-heading">Signatures</h2>
            <p>Up to {MAX_SIGNERS} people sign along the bottom. A picture of the signature is optional.</p>
            <ul className={styles.list}>
              {draft.signers.map((s, i) => (
                <li key={i} className={styles.item}>
                  <p className={styles.itemTitle}>Signer {i + 1}</p>
                  <div className={formStyles.field}>
                    <label htmlFor={`signer-name-${i}`} className={formStyles.label}>
                      Name of signer {i + 1}
                    </label>
                    <input
                      id={`signer-name-${i}`}
                      className={formStyles.input}
                      value={s.name}
                      maxLength={80}
                      onChange={(e) => patchSigner(i, { name: e.target.value })}
                    />
                  </div>
                  <div className={formStyles.field}>
                    <label htmlFor={`signer-title-${i}`} className={formStyles.label}>
                      Job title of signer {i + 1} (optional)
                    </label>
                    <input
                      id={`signer-title-${i}`}
                      className={formStyles.input}
                      value={s.title}
                      maxLength={80}
                      onChange={(e) => patchSigner(i, { title: e.target.value })}
                    />
                  </div>
                  <PictureField
                    id={`signer-sig-${i}`}
                    label={`Signature picture of signer ${i + 1} (optional)`}
                    hint="A PNG with a transparent background looks best. It is described to screen readers as the signature of this person."
                    url={images.signatures[i] ?? null}
                    hasPicture={s.signatureAssetId !== null}
                    busy={busy}
                    removeLabel={`Remove the signature picture of signer ${i + 1}`}
                    onPick={(file) =>
                      void uploadPicture(file).then((id) => {
                        if (id) patchSigner(i, { signatureAssetId: id });
                      })
                    }
                    onRemove={() => {
                      patchSigner(i, { signatureAssetId: null });
                      setStatus(`The signature picture of signer ${i + 1} was removed. Save the design to keep this.`);
                      setFocusId(`signer-sig-${i}`);
                    }}
                  />
                  <PictureField
                    id={`signer-stamp-${i}`}
                    label={`Stamp picture of signer ${i + 1} (optional)`}
                    hint="A round or square PNG with a transparent background looks best. It is placed beside the signature and is described to screen readers as the stamp of this person."
                    url={images.stamps?.[i] ?? null}
                    hasPicture={Boolean(s.stampAssetId)}
                    busy={busy}
                    removeLabel={`Remove the stamp picture of signer ${i + 1}`}
                    onPick={(file) =>
                      void uploadPicture(file).then((id) => {
                        if (id) patchSigner(i, { stampAssetId: id });
                      })
                    }
                    onRemove={() => {
                      patchSigner(i, { stampAssetId: null });
                      setStatus(`The stamp picture of signer ${i + 1} was removed. Save the design to keep this.`);
                      setFocusId(`signer-stamp-${i}`);
                    }}
                  />                  <button
                    type="button"
                    className={formStyles.secondaryButton}
                    onClick={() => {
                      setDraft((d) => ({ ...d, signers: d.signers.filter((_, xi) => xi !== i) }));
                      setStatus(`Signer ${i + 1} was removed. Save the design to keep this.`);
                      setFocusId("add-signer");
                    }}
                  >
                    Remove<span className="visually-hidden"> signer {i + 1}</span>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              id="add-signer"
              className={formStyles.secondaryButton}
              disabled={draft.signers.length >= MAX_SIGNERS}
              onClick={() => {
                const n = draft.signers.length;
                setDraft((d) => ({ ...d, signers: [...d.signers, { name: "", title: "", signatureAssetId: null }] }));
                setStatus(`Signer ${n + 1} was added.`);
                setFocusId(`signer-name-${n}`);
              }}
            >
              Add a signer
            </button>
          </section>
          <div className={styles.actions}>
            <button type="submit" className={formStyles.button} disabled={busy}>
              Save the design
            </button>
            <button
              type="button"
              className={formStyles.secondaryButton}
              disabled={busy}
              onClick={() => {
                setDraft(DEFAULT_DESIGN);
                setStatus("The design was reset to the plain default. Save the design to keep this.");
              }}
            >
              Reset to the default
            </button>
            {dirty ? <p className={styles.dirty}>You have changes that are not saved yet.</p> : null}
          </div>
          <p>
            <a href={`${url}/preview.pdf`}>Open a sample PDF of the saved design</a>
          </p>
        </form>
        <section id="preview" aria-labelledby="preview-title" className={styles.panel}>
          <h2 id="preview-title">Preview</h2>
          <p>This is how the certificate looks for a sample learner. It updates as you type.</p>
          <CertificateView
            design={draft}
            images={images}
            recipientName="Alex Example"
            courseTitle={courseTitle}
            organizationName={organizationName}
            issuedAt={issuedAt}
            headingId="preview-heading"
            headingLevel={3}
          />
        </section>
      </div>
    </>
  );
}