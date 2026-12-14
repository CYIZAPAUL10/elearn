import type { Metadata } from "next";
import { Award, Download } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { setVerificationAction } from "@/app/actions/certificates";
import Breadcrumb from "@/components/learner/Breadcrumb";
import LoadError from "@/components/learner/LoadError";
import form from "@/components/ui/Form.module.css";
import Icon from "@/components/ui/Icon";
import UrlNotice from "@/components/ui/UrlNotice";
import { getMyCertificate } from "@/lib/certificates";
import { formatIssued, verifyUrl } from "@/lib/certificates-format";
import { isUuid } from "@/lib/learning";
import { getCurrentUser } from "@/lib/session";
import styles from "./certificate.module.css";
type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
};
export const metadata: Metadata = { title: "Certificate of completion", robots: { index: false } };
const NOTICES: Record<string, string> = {
  on: "Public verification is now on.",
  off: "Public verification is now off.",
  error: "We could not change that setting. Please try again.",
};
export default async function CertificatePage({ params, searchParams }: Props) {
  const { id } = await params;
  const { notice } = await searchParams;
  if (!isUuid(id)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const result = await getMyCertificate(id);
  if (!result.ok) {
    if (result.status === 401) redirect("/login");
    if (result.status === 404) notFound();
    return <LoadError />;
  }
  const c = result.data.certificate;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const link = verifyUrl(`${proto}://${host}`, c.code);
  return (
    <div className="page-wide">
      <Breadcrumb
        items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Your certificates", href: "/certificates" },
          { label: c.courseTitle },
        ]}
      />
      {notice && NOTICES[notice] ? <UrlNotice message={NOTICES[notice]} /> : null}
      <article aria-labelledby="certificate-heading" className={styles.paper}>
        <span className={styles.seal} aria-hidden="true">
          <Icon icon={Award} />
        </span>
        <h1 id="certificate-heading" className={styles.title}>
          Certificate of completion
        </h1>
        {c.superseded ? (
          <p>
            This certificate was replaced by a newer one when your name changed.{" "}
            <Link href="/certificates">See your current certificates</Link>.
          </p>
        ) : null}
        <p className={styles.statement}>
          This certifies that <strong className={styles.name}>{c.recipientName}</strong> completed the course{" "}
          <strong className={styles.course}>{c.courseTitle}</strong>, offered by {c.organizationName}.
        </p>
        <p className={styles.date}>
          Date issued: <time dateTime={c.issuedAt}>{formatIssued(c.issuedAt)}</time>.
        </p>
      </article>
      {c.superseded ? null : (
        <>
          <section aria-labelledby="download-heading" className={styles.panel}>
            <h2 id="download-heading">Download</h2>
            <p>
              <a className={styles.download} href={`/certificates/${c.id}/pdf`}>
                <Icon icon={Download} />
                Download your certificate as an accessible PDF (one page)
              </a>
            </p>
          </section>
          <section aria-labelledby="verify-heading" className={styles.panel}>
            <h2 id="verify-heading">Public verification</h2>
            {c.verificationEnabled ? (
              <>
                <p>
                  Public verification is on. Anyone with this address can check that your certificate is real.
                  They see only your name, the course, the organisation and the date.
                </p>
                <p className={styles.address}>
                  Verification address: <a href={link}>{link}</a>
                </p>
                <p>Certificate code: {c.code}</p>
              </>
            ) : (
              <p>
                Public verification is off. Nobody can check this certificate with its address until you turn
                it back on.
              </p>
            )}
            <form action={setVerificationAction}>
              <input type="hidden" name="id" value={c.id} />
              <input type="hidden" name="enabled" value={c.verificationEnabled ? "false" : "true"} />
              <button type="submit" className={form.button}>
                {c.verificationEnabled ? "Turn off public verification" : "Turn on public verification"}
              </button>
            </form>
          </section>
        </>
      )}
    </div>
  );
}