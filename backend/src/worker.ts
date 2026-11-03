import { env } from "./config/env";
import { BULK_IMPORT_QUEUE, getBoss } from "./lib/queue";
import { processBulkImport } from "./modules/orgs/bulk-import.service";

async function main() {
  const boss = await getBoss();
  await boss.work<{ importId: string }>(BULK_IMPORT_QUEUE, async ([job]) => {
    await processBulkImport(job.data.importId);
  });
  console.log(`Worker started (${env.NODE_ENV}). Waiting for jobs on "${BULK_IMPORT_QUEUE}".`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});