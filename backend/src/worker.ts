import { env } from "./config/env";
import { BULK_IMPORT_QUEUE, CERTIFICATE_QUEUE, getBoss } from "./lib/queue";
import { issueCertificate, issueMissingCertificates } from "./modules/certificates/issue";
import { MEDIA_CLEANUP_QUEUE, runMediaCleanup } from "./modules/media/cleanup-db";
import { processBulkImport } from "./modules/orgs/bulk-import.service";

async function main() {
  const boss = await getBoss();
  await boss.work<{ importId: string }>(BULK_IMPORT_QUEUE, async ([job]) => {
    await processBulkImport(job.data.importId);
  });

  await boss.work<{ enrollmentId: string }>(CERTIFICATE_QUEUE, async ([job]) => {
    const result = await issueCertificate(job.data.enrollmentId);
    console.log(`Certificate for enrollment ${job.data.enrollmentId}: ${result}.`);
  });

    // Nightly safety net for certificates whose job was lost, and once at startup.
  const CERTIFICATE_SWEEP_QUEUE = "certificate-sweep";
  await boss.createQueue(CERTIFICATE_SWEEP_QUEUE);
  await boss.work(CERTIFICATE_SWEEP_QUEUE, async () => {
    const r = await issueMissingCertificates();
    console.log(`Certificate sweep: checked ${r.checked}, issued ${r.issued}.`);
  });
  await boss.schedule(CERTIFICATE_SWEEP_QUEUE, "41 3 * * *");
  await boss.send(CERTIFICATE_SWEEP_QUEUE, {});
  // Removes abandoned and unused media from Cloudinary: nightly, and once at startup.
  await boss.createQueue(MEDIA_CLEANUP_QUEUE);
  await boss.work(MEDIA_CLEANUP_QUEUE, async () => {
    const r = await runMediaCleanup();
    console.log(`Media cleanup: removed ${r.removed}, kept ${r.kept}, failed ${r.failed}.`);
  });
  await boss.schedule(MEDIA_CLEANUP_QUEUE, "17 3 * * *");
  await boss.send(MEDIA_CLEANUP_QUEUE, {});

  console.log(
    `Worker started (${env.NODE_ENV}). Waiting for jobs on "${BULK_IMPORT_QUEUE}", "${CERTIFICATE_QUEUE}" and "${MEDIA_CLEANUP_QUEUE}".`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});