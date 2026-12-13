import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import DeleteForm from "@/components/account/DeleteForm";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import { getDeleteInfo } from "@/lib/account.server";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Delete your account", robots: { index: false } };

export default async function DeleteAccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const info = await getDeleteInfo();
  if (!info.ok) {
    if (info.status === 401) redirect("/login");
    return <LoadError />;
  }

  return (
    <>
      <Breadcrumb
        items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Your account", href: "/account" },
          { label: "Delete your account" },
        ]}
      />
      <h1>Delete your account</h1>

      {!info.data.allowed ? (
        <p>
          Only learners can delete their own account here. If you are an instructor or an admin, ask another
          admin for help.
        </p>
      ) : (
        <>
          <p>
            <strong>This cannot be undone.</strong> Your account is erased at once and you are signed out.
          </p>

          <section aria-labelledby="erased-heading" className={styles.section}>
            <h2 id="erased-heading">What will be erased</h2>
            <ul>
              <li>Your sign-in details: email address or username, and password.</li>
              <li>Your lesson progress, quiz attempts and answers.</li>
              <li>Your display settings, and any assistive technology choices you shared.</li>
              <li>Your enrolments in courses.</li>
            </ul>
          </section>

          <section aria-labelledby="stays-heading" className={styles.section}>
            <h2 id="stays-heading">What stays</h2>
            <ul>
              <li>
                The certificates you earned. They keep your name, and anyone who has a certificate code can
                still check it.
              </li>
              <li>A record that an account was deleted, with none of your personal details.</li>
            </ul>
            <p>You can download a copy of your data first, if you want to keep it.</p>
            <p>
              <a href="/account/data-export">Download a copy of my data (JSON file)</a>
            </p>
          </section>

          <section aria-labelledby="confirm-heading" className={styles.section}>
            <h2 id="confirm-heading">Confirm</h2>
            <DeleteForm phrase={info.data.phrase} needsPassword={info.data.needsPassword} />
          </section>
        </>
      )}

      <p>
        <Link href="/account">Back to your account</Link>
      </p>
    </>
  );
}