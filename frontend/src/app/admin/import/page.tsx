import type { Metadata } from "next";
import AccessNotice from "@/components/ui/AccessNotice";
import { ArrowLeft, Download } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import ImportForm from "@/components/admin/ImportForm";
import Icon from "@/components/ui/Icon";
import AdminHeader from "@/components/admin/AdminHeader";
import UrlNotice from "@/components/ui/UrlNotice";
import { apiFetch } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import styles from "../admin.module.css";
export const metadata: Metadata = { title: "Import invitations" };
type ImportRecord = {
  id: string;
  status: string;
  totalRows: number;
  createdCount: number;
  errorCount: number;
  createdAt: string;
};
const STATUS: Record<string, string> = {
  queued: "Waiting to start",
  processing: "Sending invitations",
  done: "Finished",
  failed: "Failed",
};
function formatDateTime(iso: string) {
  return `${new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })} UTC`;
}
export default async function ImportPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("admin")) {
    return (
      <AccessNotice>This page is for organisation admins. Ask your organisation if you need access.</AccessNotice>
    );
  }
  const { notice } = await searchParams;
  let imports: ImportRecord[] | null = null;
  try {
    const res = await apiFetch("/orgs/current/bulk-imports");
    if (res.ok) imports = ((await res.json()) as { imports: ImportRecord[] }).imports;
  } catch {
    imports = null;
  }
  return (
    <div className="page-wide">
      <AdminHeader kind="import">Import invitations from a file</AdminHeader>
      {notice === "import_started" ? (
        <UrlNotice message="Your file was received and the invitations are being sent. Reload this page in a minute to see the result." />
      ) : null}
      <p>
        <Link href="/admin">
          <Icon icon={ArrowLeft} before />
          Back to managing your organisation
        </Link>
      </p>
      <p>
        <a href="/invite-template.csv" download>
          <Icon icon={Download} before />
          Download a template file
        </a>
      </p>
      <div className={styles.section}>
        <ImportForm />
      </div>
      <section aria-labelledby="history-heading" className={styles.section}>
        <h2 id="history-heading">Recent imports</h2>
        {imports === null ? (
          <p>We could not load your imports. Please try again later.</p>
        ) : imports.length === 0 ? (
          <p>You have not imported any files yet.</p>
        ) : (
          <div role="region" aria-labelledby="history-heading" tabIndex={0} className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Started</th>
                  <th scope="col">Status</th>
                  <th scope="col">Rows</th>
                  <th scope="col">Invited</th>
                  <th scope="col">Problems</th>
                  <th scope="col">Report</th>
                </tr>
              </thead>
              <tbody>
                {imports.map((i) => (
                  <tr key={i.id}>
                    <td>{formatDateTime(i.createdAt)}</td>
                    <td>{STATUS[i.status] ?? i.status}</td>
                    <td>{i.totalRows}</td>
                    <td>{i.status === "done" ? i.createdCount : "Not yet"}</td>
                    <td>{i.status === "done" ? i.errorCount : "Not yet"}</td>
                    <td>
                      {i.errorCount > 0 ? (
                        <a href={`/api/orgs/current/bulk-imports/${i.id}/errors.csv`} download>
                          Download problem report
                          <span className={styles.visuallyHidden}>
                            {" "}
                            for the import started {formatDateTime(i.createdAt)}
                          </span>
                        </a>
                      ) : (
                        <>
                          <span aria-hidden="true">{"\u2014"}</span>
                          <span className={styles.visuallyHidden}>No report</span>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}