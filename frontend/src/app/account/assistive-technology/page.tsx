import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { saveAtAction, withdrawAtAction } from "@/app/actions/at";
import styles from "@/app/admin/admin.module.css";
import PageNotice from "@/components/auth/PageNotice";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import SubmitButton from "@/components/ui/SubmitButton";
import UrlNotice from "@/components/ui/UrlNotice";
import type { AtOption } from "@/lib/at";
import { CONSENT_POINTS } from "@/lib/at-consent";
import { getAtProfile } from "@/lib/at.server";
import { formatDay } from "@/lib/reports";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Share how you use assistive technology", robots: { index: false } };

const NOTICES: Record<string, { text: string; ok: boolean }> = {
  saved: { text: "Your choices were saved. Thank you.", ok: true },
  withdrawn: { text: "You withdrew. What you shared was deleted.", ok: true },
  choose: { text: "Choose at least one option.", ok: false },
  invalid: {
    text: "Choose at least one option. The option for not using assistive technology cannot be combined with others.",
    ok: false,
  },
  busy: { text: "Too many attempts. Wait a minute and try again.", ok: false },
  failed: { text: "Your choices could not be saved. Please try again.", ok: false },
};

function ChoicesForm({ options, chosen, button }: { options: AtOption[]; chosen: Set<string>; button: string }) {
  return (
    <form action={saveAtAction}>
      <fieldset className={styles.fieldset}>
        <legend>Which assistive technology do you use?</legend>
        <p>You can choose more than one. If you do not use any, choose only the last option.</p>
        <div className={styles.checkList}>
          {options.map((o) => (
            <div key={o.id} className={styles.checkRow}>
              <input type="checkbox" id={`at-${o.id}`} name="selection" value={o.id} defaultChecked={chosen.has(o.id)} />
              <label htmlFor={`at-${o.id}`}>{o.label}</label>
            </div>
          ))}
        </div>
      </fieldset>
      <SubmitButton>{button}</SubmitButton>
    </form>
  );
}

export default async function AssistiveTechnologyPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [{ notice }, result] = await Promise.all([searchParams, getAtProfile()]);
  if (!result.ok) {
    if (result.status === 401) redirect("/login");
    if (result.status === 404) notFound();
    return <LoadError />;
  }
  const { options, profile } = result.data;
  const chosen = new Set(profile?.selection ?? []);
  const flash = notice && Object.hasOwn(NOTICES, notice) ? NOTICES[notice] : null;

  return (
    <>
      {flash?.ok ? <UrlNotice message={flash.text} /> : null}
      {flash && !flash.ok ? <PageNotice message={flash.text} /> : null}
      <Breadcrumb items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Assistive technology" }]} />
      <h1>Share how you use assistive technology</h1>
      <p>This is optional. You can use every course without sharing anything.</p>

      <section aria-labelledby="terms-heading" className={styles.section}>
        <h2 id="terms-heading">What you are agreeing to</h2>
        <ul>
          {CONSENT_POINTS.map((p) => (
            <li key={p.heading}>
              <strong>{p.heading}</strong> {p.text}
            </li>
          ))}
        </ul>
      </section>

      {profile ? (
        <>
          <section aria-labelledby="mine-heading" className={styles.section}>
            <h2 id="mine-heading">Your choices</h2>
            <p>
              You agreed on {formatDay(profile.consentAt)}. You shared:{" "}
              {options.filter((o) => chosen.has(o.id)).map((o) => o.label).join(", ")}.
            </p>
            <ChoicesForm options={options} chosen={chosen} button="Save my changes" />
          </section>
          <section aria-labelledby="withdraw-heading" className={styles.section}>
            <h2 id="withdraw-heading">Withdraw</h2>
            <p>This deletes what you shared. You can share again later if you want to.</p>
            <form action={withdrawAtAction}>
              <SubmitButton>Withdraw and delete my choices</SubmitButton>
            </form>
          </section>
        </>
      ) : (
        <section aria-labelledby="share-heading" className={styles.section}>
          <h2 id="share-heading">Share your choices</h2>
          <p>Pressing the button below means you agree to what is written above.</p>
          <ChoicesForm options={options} chosen={chosen} button="I agree and share my choices" />
        </section>
      )}

      <p>
        <Link href="/dashboard">Back to your dashboard</Link>
      </p>
    </>
  );
}