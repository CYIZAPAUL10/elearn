import type { Metadata } from "next";
import { Award } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import Breadcrumb from "@/components/learner/Breadcrumb";
import grid from "@/components/ui/CardGrid.module.css";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import { formatIssued } from "@/lib/certificates-format";
import { getMyCertificates } from "@/lib/certificates";
import { getCurrentUser } from "@/lib/session";
export const metadata: Metadata = { title: "Your certificates", robots: { index: false } };
export default async function CertificatesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const result = await getMyCertificates();
  if (!result.ok && result.status === 401) redirect("/login");
  return (
    <div className="page-wide">
      <Breadcrumb items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Your certificates" }]} />
      <h1>Your certificates</h1>
      {!result.ok ? (
        <p>We could not load your certificates. Please try again in a few minutes.</p>
      ) : result.data.certificates.length === 0 ? (
        <EmptyState icon={Award} title="No certificates yet">
          You do not have a certificate yet. When you complete every required lesson and quiz in a
          course, your certificate appears here.
        </EmptyState>
      ) : (
        <ul className={grid.grid}>
          {result.data.certificates.map((c) => (
            <li key={c.id} className={grid.card}>
              <Icon icon={Award} />
              <h2 style={{ margin: 0, fontSize: "var(--step-1)" }}>
                <Link href={`/certificates/${c.id}`} prefetch={false}>
                  {c.courseTitle}
                </Link>
              </h2>
              <p style={{ margin: 0 }}>
                {c.organizationName}. Issued on <time dateTime={c.issuedAt}>{formatIssued(c.issuedAt)}</time>.
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}