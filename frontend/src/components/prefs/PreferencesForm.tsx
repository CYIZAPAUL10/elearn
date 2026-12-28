"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { savePreferencesAction } from "@/app/actions/preferences";
import PageNotice from "@/components/auth/PageNotice";
import styles from "@/components/ui/Form.module.css";
import layout from "./PreferencesForm.module.css";
import SuccessMessage from "@/components/ui/SuccessMessage";
import { parsePrefs, prefsToAttributes, type Prefs } from "@/lib/prefs";

type Field = {
  name: Exclude<keyof Prefs, "underlineLinks">;
  legend: string;
  options: readonly (readonly [string, string])[];
};

const FIELDS: readonly Field[] = [
  { name: "theme", legend: "Colour theme", options: [["system", "Match my device (default)"], ["light", "Light"], ["dark", "Dark"], ["high-contrast", "High contrast"]] },
  { name: "textScale", legend: "Text size", options: [["100", "100% (default)"], ["110", "110%"], ["125", "125%"], ["150", "150%"], ["175", "175%"], ["200", "200%"]] },
  { name: "fontFamily", legend: "Font", options: [["system", "Standard (default)"], ["dyslexia", "Dyslexia-friendly"]] },
  { name: "lineSpacing", legend: "Line spacing", options: [["normal", "Normal (default)"], ["relaxed", "Relaxed"], ["loose", "Loose"]] },
  { name: "letterSpacing", legend: "Letter spacing", options: [["normal", "Normal (default)"], ["wide", "Wide"], ["wider", "Extra wide"]] },
  { name: "readingWidth", legend: "Reading width", options: [["narrow", "Narrow"], ["medium", "Medium (default)"], ["wide", "Wide"]] },
  { name: "reduceMotion", legend: "Motion", options: [["system", "Match my device (default)"], ["reduce", "Reduce motion"]] },
];

function apply(prefs: Prefs) {
  const root = document.documentElement;
  for (const [name, value] of Object.entries(prefsToAttributes(prefs))) root.setAttribute(name, value);
}

export default function PreferencesForm({ initial, signedIn }: { initial: Prefs; signedIn: boolean }) {
  const [state, formAction] = useActionState(savePreferencesAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const saved = state?.prefs ?? initial;
  const savedRef = useRef(saved);
  savedRef.current = saved;

  // Leaving the page without saving puts the saved look back.
  useEffect(() => () => apply(savedRef.current), []);

  // Choices show at once. Nothing is saved until Save is pressed.
  function preview() {
    if (formRef.current) apply(parsePrefs(Object.fromEntries(new FormData(formRef.current).entries())));
  }

  return (
    <form ref={formRef} action={formAction} onChange={preview}>
      {state?.outcome === "saved" ? (
        <SuccessMessage
          key={state.at}
          message={
            signedIn
              ? "Your display settings were saved to your account."
              : "Your display settings were saved on this device. Sign in to keep them with your account."
          }
        />
      ) : null}
      {state?.outcome === "reset" ? (
        <SuccessMessage key={state.at} message="Your display settings were reset to the defaults." />
      ) : null}
      {state?.outcome === "device_only" ? (
        <PageNotice
          key={state.at}
          message="Your settings were saved on this device, but we could not save them to your account, so they may not take effect or follow you to other devices. Please try again."
        />
      ) : null}

      <section aria-labelledby="preview-heading" className={layout.preview}>
        <h2 id="preview-heading">Preview</h2>
        <p>
          This is sample text. Read it while you choose. A{" "}
          <Link href="/dashboard" prefetch={false}>
            sample link
          </Link>{" "}
          sits inside this sentence.
        </p>
      </section>

      <div key={state?.at ?? "initial"} className={layout.groups}>
        {FIELDS.map((f) => (
          <fieldset key={f.name} className={styles.fieldset}>
            <legend className={styles.label}>{f.legend}</legend>
            {f.options.map(([value, label]) => {
              const id = `pref-${f.name}-${value}`;
              return (
                <div key={value} className={`${styles.check} ${layout.option}`}>
                  <input
                    type="radio"
                    id={id}
                    name={f.name}
                    value={value}
                    defaultChecked={String(saved[f.name]) === value}
                  />
                  <label htmlFor={id}>{label}</label>
                </div>
              );
            })}
          </fieldset>
        ))}
        <fieldset className={styles.fieldset}>
          <legend className={styles.label}>Links</legend>
          <div className={`${styles.check} ${layout.option}`}>
            <input type="checkbox" id="pref-underlineLinks" name="underlineLinks" defaultChecked={saved.underlineLinks} />
            <label htmlFor="pref-underlineLinks">Draw a thicker underline under every link</label>
          </div>
        </fieldset>
      </div>

      <div className={styles.actions}>
        <button type="submit" name="intent" value="save" className={styles.button}>
          Save settings
        </button>
        <button type="submit" name="intent" value="reset" className={styles.secondaryButton}>
          Reset to defaults
        </button>
      </div>
    </form>
  );
}
