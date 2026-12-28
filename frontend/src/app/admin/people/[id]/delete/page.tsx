import type { Metadata } from "next";
import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import AdminHeader from "@/components/admin/AdminHeader";
import { DeleteMemberForm } from "@/components/admin/MemberForms";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import AccessNotice from "@/components/ui/AccessNotice";
import Icon from "@/components/ui/Icon";
import { isUuid } from "@/lib/learning";
import { getPeople } from "@/lib/people.server";
import { getCurrentUser } from "@/lib/session";
export const metadata: Metadata = { title: "Delete a person", robots: { index: false } };
export default async function DeletePersonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const people = await getPeople();
  if (!people.ok) {
    if (people.status === 401) redirect("/login");
    if (people.status === 403) return <AccessNotice>Only admins can manage people.</AccessNotice>;
    return <LoadError />;
  }
  const m = people.data.find((p) => p.id === id);
  if (!m) notFound();
  return (
    <>
      <Breadcrumb
        items={[
          { label: "Admin", href: "/admin" },
          { label: "People, roles and access", href: "/admin/people" },
          { label: m.displayName, href: `/admin/people/${m.id}` },
          { label: "Delete" },
        ]}
      />
      <AdminHeader>Delete {m.displayName}</AdminHeader>
      {m.id === user.id ? (
        <p>You cannot delete your own account here.</p>
      ) : (
        <>
          <p className={styles.warning}>
            <Icon icon={TriangleAlert} before />
            <strong>This cannot be undone.</strong> The person is signed out at once.
          </p>
          <section aria-labelledby="gone-heading" className={styles.section}>
            <h2 id="gone-heading">What will be removed</h2>
            <ul>
              <li>Their name, email address, username and password, and their sign-in methods.</li>
              <li>Their roles, display settings and any assistive technology choices.</li>
              <li>Unused invitations to their email address.</li>
            </ul>
          </section>
          <section aria-labelledby="stays-heading" className={styles.section}>
            <h2 id="stays-heading">What stays</h2>
            <ul>
              <li>
                Their lesson progress, quiz attempts and enrolments, shown in reports as &ldquo;Former member&rdquo;.
              </li>
              <li>
                Their certificates. A certificate keeps the name printed on it, and the certificate code still
                verifies.
              </li>
              <li>Their email address and username can be used again for a new account.</li>
            </ul>
          </section>
          <section aria-labelledby="confirm-heading" className={styles.section}>
            <h2 id="confirm-heading">Confirm</h2>
            <DeleteMemberForm id={m.id} />
          </section>
        </>
      )}
      <p>
        <Link href={`/admin/people/${m.id}/edit`}>Back without deleting</Link>
      </p>
    </>
  );
}
