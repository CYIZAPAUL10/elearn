import type { Metadata } from "next";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import CenterCard from "@/components/ui/CenterCard";
import { verifyCertificate } from "@/lib/certificates";
import { formatIssued, VERIFY_CODE } from "@/lib/certificates-format";
import styles from "./verify.module.css";
type Props = { params: Promise<{ code: string }> };
export const metadata: Metadata = { title: "Certificate check", robots: { index: false } };
export default async function VerifyPage({ params }: Props) {
  const { code } = await params;
  const outcome = VERIFY_CODE.test(code) ? await verifyCertificate(code) : ({ kind: "unknown" } as const);
  const valid = outcome.kind === "found" ? outcome.result.valid : false;
  return (
    <CenterCard icon={valid ? ShieldCheck : ShieldAlert} title="Certificate check">
      {outcome.kind === "unknown" ? (
        <p>We could not find a certificate with this code. Check the address and try again.</p>
      ) : outcome.kind === "busy" ? (
        <p>Too many checks were made. Please wait a minute and try again.</p>
      ) : outcome.kind === "error" ? (
        <p>We could not check this certificate right now. Please try again in a few minutes.</p>
      ) : outcome.result.valid ? (
        <>
          <p>This certificate is valid.</p>
          <dl className={styles.facts}>
            <dt>Name</dt>
            <dd>{outcome.result.name}</dd>
            <dt>Course</dt>
            <dd>{outcome.result.course}</dd>
            <dt>Organisation</dt>
            <dd>{outcome.result.organization}</dd>
            <dt>Date issued</dt>
            <dd>
              <time dateTime={outcome.result.date}>{formatIssued(outcome.result.date)}</time>
            </dd>
          </dl>
        </>
      ) : (
        <p>
          This certificate has been replaced by a newer one. Ask the certificate holder for their current
          verification address.
        </p>
      )}
    </CenterCard>
  );
}