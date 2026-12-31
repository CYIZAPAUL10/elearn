import { takeBackup } from "./lib/backup";
import { db } from "./lib/db";
import { issueMissingCertificates } from "./modules/certificates/issue";
import { runMediaCleanup } from "./modules/media/cleanup-db";
import { processBulkImport } from "./modules/orgs/bulk-import.service";
// Runs every background job once and stops. A nightly cron job starts it on hosts that
// cannot keep the worker running (JOBS_MODE=inline). Safe to run at any time.
const MINUTE = 60_000;
async function backUp() {
  const dir = process.env.BACKUP_DIR;
  if (!dir) return console.log("Backup: off (BACKUP_DIR is not set).");
  const r = await takeBackup(dir);
  console.log(`Backup: saved ${r.name}, ${r.rows} rows from ${r.tables} tables, old copies removed ${r.removed}.`);
}
async function finishImports() {
  // Left "processing" for an hour: the server stopped part-way. Mark it failed, so the
  // admin can see it and start a new import. It is not re-run, because some invitations
  // have already been sent.
  const stuck = await db.bulkImport.updateMany({
    where: { status: "processing", createdAt: { lt: new Date(Date.now() - 60 * MINUTE) } },
    data: { status: "failed", completedAt: new Date() },
  });
  const waiting = await db.bulkImport.findMany({ where: { status: "queued" }, select: { id: true } });
  for (const i of waiting) await processBulkImport(i.id);
  console.log(`Imports: finished ${waiting.length}, marked failed ${stuck.count}.`);
}
async function sweepCertificates() {
  const r = await issueMissingCertificates();
  console.log(`Certificate sweep: checked ${r.checked}, issued ${r.issued}.`);
}
async function cleanMedia() {
  const r = await runMediaCleanup();
  console.log(`Media cleanup: removed ${r.removed}, kept ${r.kept}, failed ${r.failed}.`);
}
async function main() {
  // The copy comes first, before any job changes or removes something.
  // One job failing must not stop the others.
  for (const job of [backUp, finishImports, sweepCertificates, cleanMedia]) {
    try {
      await job();
    } catch (err) {
      process.exitCode = 1;
      console.error(`Job ${job.name} failed`, err);
    }
  }
  await db.$disconnect();
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
