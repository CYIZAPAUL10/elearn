import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import NameForm from "@/components/account/NameForm";
import Breadcrumb from "@/components/learner/Breadcrumb";
import { getAtProfile } from "@/lib/at.server";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const at = await getAtProfile();

  return (
    <>
      <Breadcrumb items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Your account" }]} />
      <h1>Your account</h1>

      <section aria-labelledby="name-heading" className={styles.section}>
        <h2 id="name-heading">Your name</h2>
              <p>
        <Link href="/account">Your account</Link>
      </p>
        <p>
          Your certificates show this name. If you change it, new certificates with your new name are issued.
        </p>
        <NameForm current={user.displayName} />
      </section>

      <section aria-labelledby="more-heading" className={styles.section}>
        <h2 id="more-heading">More</h2>
        <ul>
          <li>
            <Link href="/preferences">Display preferences</Link>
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