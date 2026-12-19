import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import styles from "@/app/admin/admin.module.css";
import AdminHeader from "@/components/admin/AdminHeader";
import { AddPersonForm } from "@/components/admin/MemberForms";
import Breadcrumb from "@/components/learner/Breadcrumb";
import AccessNotice from "@/components/ui/AccessNotice";
import { getCurrentUser } from "@/lib/session";
export const metadata: Metadata = { title: "Add a person", robots: { index: false } };
export default async function NewPersonPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("admin")) return <AccessNotice>Only admins can add people.</AccessNotice>;
  return (
    <>
      <Breadcrumb
        items={[
          { label: "Admin", href: "/admin" },
          { label: "People, roles and access", href: "/admin/people" },
          { label: "Add a person" },
        ]}
      />
      <AdminHeader kind="people">Add a person</AdminHeader>
      <p>
        You choose a temporary password. Give it to the person in person or by phone. They must replace it with
        their own password the first time they sign in. The password is not shown again.
      </p>
      <section aria-labelledby="new-heading" className={styles.section}>
        <h2 id="new-heading">Details</h2>
        <AddPersonForm />
      </section>
      <p>
        <Link href="/admin/people">Back to people</Link>
      </p>
    </>
  );
}