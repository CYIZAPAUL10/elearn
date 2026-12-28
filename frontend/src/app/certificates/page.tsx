import type { Metadata } from "next";
import { Award, Download, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import Breadcrumb from "@/components/learner/Breadcrumb";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import StatusChip from "@/components/ui/StatusChip";
import { formatIssued } from "@/lib/certificates-format";
import { getMyCertificates } from "@/lib/certificates";
import { getCurrentUser } from "@/lib/session";
import styles from "./certificates.module.css";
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
          course that gives a certificate, it appears here.
        </EmptyState>
      ) : (
        <ul className={styles.grid}>
          {result.data.certificates.map((c) => (
            <li key={c.id} className={styles.card}>
              <div className={styles.cover} aria-hidden="true">
                <span className={styles.seal}>
                  <Icon icon={Award} />
                </span>
              </div>
              <div className={styles.body}>
                <h2 className={styles.cardTitle}>
                  <Link href={`/certificates/${c.id}`} prefetch={false}>
                    {c.courseTitle}
                  </Link>
                </h2>
                <p className={styles.meta}>
                  {c.organizationName}. Issued on <time dateTime={c.issuedAt}>{formatIssued(c.issuedAt)}</time>.
                </p>
                <StatusChip
                  tone={c.verificationEnabled ? "done" : "new"}
                  icon={c.verificationEnabled ? ShieldCheck : ShieldAlert}
                >
                  {c.verificationEnabled ? "Public check is on" : "Public check is off"}
                </StatusChip>
                <p className={styles.actions}>
                  <Link className={styles.primary} href={`/certificates/${c.id}`} prefetch={false}>
                    View<span className="visually-hidden"> the certificate for {c.courseTitle}</span>
                  </Link>
                  <a className={styles.secondary} href={`/certificates/${c.id}/pdf`}>
                    <Icon icon={Download} />
                    Download PDF<span className="visually-hidden"> for {c.courseTitle}</span>
                  </a>
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
