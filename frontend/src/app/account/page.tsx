import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import PageNotice from "@/components/auth/PageNotice";
import NameForm from "@/components/account/NameForm";
import Breadcrumb from "@/components/learner/Breadcrumb";
import { getAtProfile } from "@/lib/at.server";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

const EXPORT_NOTICES: Record<string, string> = {
  busy: "You have downloaded your data several times already. Please try again in an hour.",
  failed: "Your data could not be prepared. Please try again.",
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ export?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [{ export: exportCode }, at] = await Promise.all([searchParams, getAtProfile()]);
  const exportMessage = exportCode && Object.hasOwn(EXPORT_NOTICES, exportCode) ? EXPORT_NOTICES[exportCode] : null;

  return (
    <>
      {exportMessage ? <PageNotice message={exportMessage} /> : null}
      <Breadcrumb items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Your account" }]} />
      <h1>Your account</h1>

      <section aria-labelledby="name-heading" className={styles.section}>
        <h2 id="name-heading">Your name</h2>
        <p>
          Your certificates show this name. If you change it, new certificates with your new name are issued.
        </p>
        <NameForm current={user.displayName} />
      </section>

      <section aria-labelledby="data-heading" className={styles.section}>
        <h2 id="data-heading">Your data</h2>
        <p>
          You can download a copy of the personal data this platform holds about you. The file includes your
          account details, enrolments, lesson progress, quiz attempts and answers, certificates and display
          settings, and your assistive technology choices if you shared any. It never includes your password.
        </p>
        <p>
          <a href="/account/data-export">Download a copy of my data (JSON file)</a>
        </p>
      </section>
      {user.roles.length === 1 && user.roles[0] === "learner" ? (
        <section aria-labelledby="delete-heading" className={styles.section}>
          <h2 id="delete-heading">Delete your account</h2>
          <p>You can erase your account and your learning records. This cannot be undone.</p>
          <p>
            <Link href="/account/delete">Delete my account</Link>
          </p>
        </section>
      ) : null}
      <section aria-labelledby="more-heading" className={styles.section}>
        <h2 id="more-heading">More</h2>
        <ul>
          <li>
            <Link href="/preferences">Display settings</Link>
          </li>
          <li>
            <Link href="/account/password">Change your password</Link>
          </li>
          <li>
            <Link href="/certificates">Your certificates</Link>
          </li>
          {at.ok ? (
            <li>
              <Link href="/account/assistive-technology">Share how you use assistive technology (optional)</Link>
            </li>
          ) : null}
        </ul>
      </section>
    </>
  );
}