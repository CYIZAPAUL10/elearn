import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import AdminHeader from "@/components/admin/AdminHeader";
import { DetailsForm, SetPasswordForm } from "@/components/admin/MemberForms";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import AccessNotice from "@/components/ui/AccessNotice";
import form from "@/components/ui/Form.module.css";
import UrlNotice from "@/components/ui/UrlNotice";
import { isUuid } from "@/lib/learning";
import { getPeople } from "@/lib/people.server";
import { getCurrentUser } from "@/lib/session";
export const metadata: Metadata = { title: "Edit a person", robots: { index: false } };
export default async function EditPersonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { notice } = await searchParams;
  const people = await getPeople();
  if (!people.ok) {
    if (people.status === 401) redirect("/login");
    if (people.status === 403) return <AccessNotice>Only admins can manage people.</AccessNotice>;
    return <LoadError />;
  }
  const m = people.data.find((p) => p.id === id);
  if (!m) notFound();
  const isSelf = m.id === user.id;
  return (
    <>
      {notice === "created" ? (
        <UrlNotice message="The person was added. Give them the temporary password in person or by phone. They must choose their own the first time they sign in." />
      ) : null}
      <Breadcrumb
        items={[
          { label: "Admin", href: "/admin" },
          { label: "People, roles and access", href: "/admin/people" },
          { label: m.displayName, href: `/admin/people/${m.id}` },
          { label: "Edit" },
        ]}
      />
      <AdminHeader>Edit {m.displayName}</AdminHeader>
      {isSelf ? (
        <p>
          This is your own account. Change your name and password on <Link href="/account">your account page</Link>.
        </p>
      ) : (
        <>
          <section aria-labelledby="details-heading" className={styles.section}>
            <h2 id="details-heading">Details</h2>
            <p>
              Changing the email address or the username signs the person out everywhere. A new email address is
              treated as not yet confirmed. Changing the name issues their certificates again with the new name.
            </p>
            <DetailsForm id={m.id} displayName={m.displayName} email={m.email ?? ""} username={m.username ?? ""} />
          </section>
          <section aria-labelledby="password-heading" className={styles.section}>
            <h2 id="password-heading">Set a temporary password</h2>
            <p>
              The person is signed out everywhere and must choose their own password the next time they sign in. You
              will not be able to see it again.
            </p>
            <SetPasswordForm id={m.id} />
          </section>
          <section aria-labelledby="delete-heading" className={styles.section}>
            <h2 id="delete-heading">Delete this person</h2>
            <p>
              Their personal details are removed. Their progress and certificates stay, under the name &ldquo;Former
              member&rdquo;.
            </p>
            <p>
              <Link className={`${form.secondaryButton} ${form.danger}`} href={`/admin/people/${m.id}/delete`}>Delete {m.displayName}&hellip;</Link>
            </p>
          </section>
        </>
      )}
      <p>
        <Link href={`/admin/people/${m.id}`}>Back to this person</Link>
      </p>
    </>
  );
}
