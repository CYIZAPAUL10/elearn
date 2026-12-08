import PgBoss from "pg-boss";
import { env } from "../config/env";

export const BULK_IMPORT_QUEUE = "bulk-invite-import";
export const CERTIFICATE_QUEUE = "certificate-issue";

let bossPromise: Promise<PgBoss> | null = null;

// Created on first use, so tests and routes that never queue a job
// do not open a database connection.
export function getBoss(): Promise<PgBoss> {
  if (!bossPromise) {
    bossPromise = (async () => {
      const boss = new PgBoss({ connectionString: env.DIRECT_URL, max: 2 });
      boss.on("error", (err) => console.error("pg-boss error", err));
      await boss.start();
      await boss.createQueue(BULK_IMPORT_QUEUE);
      await boss.createQueue(CERTIFICATE_QUEUE);
      return boss;
    })();
    bossPromise.catch(() => {
      bossPromise = null;
    });
  }
  return bossPromise;
}