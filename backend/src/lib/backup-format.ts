// The pure parts of the daily copy, so they can be tested without a database.
export const FORMAT = 1;
export const KEEP_COPIES = 14;
const NAME = /^rata-\d{4}-\d{2}-\d{2}-\d{4}\.jsonl\.gz$/;

// Short-lived security records. Leaving them out means everyone signs in again after a restore.
export const SKIPPED_TABLES = new Set([
  "_prisma_migrations",
  "session",
  "login_throttle",
  "password_reset_code",
]);

export type Header = { format: number; takenAt: string; migrations: string[]; tables: string[] };
export type Footer = { counts: Record<string, number> };
export type Reference = { child: string; parent: string };

export function backupName(now: Date): string {
  const iso = now.toISOString();
  return `rata-${iso.slice(0, 10)}-${iso.slice(11, 13)}${iso.slice(14, 16)}.jsonl.gz`;
}

/** Copies to delete: only files with our own name, and never one of the newest. */
export function oldCopies(files: string[], keep = KEEP_COPIES): string[] {
  return files.filter((f) => NAME.test(f)).sort().reverse().slice(keep);
}

/** Puts every table after the tables it points to, so rows can be added back in this order. */
export function parentsFirst(tables: string[], references: Reference[]): string[] {
  const left = new Set(tables);
  const order: string[] = [];
  while (left.size > 0) {
    const ready = [...left]
      .filter((t) => !references.some((r) => r.child === t && r.parent !== t && left.has(r.parent)))
      .sort();
    if (ready.length === 0) throw new Error(`These tables point at each other: ${[...left].join(", ")}`);
    for (const t of ready) {
      left.delete(t);
      order.push(t);
    }
  }
  return order;
}

// Table names come from the database itself or from a copy, never from a visitor.
export function quoted(table: string): string {
  if (!/^[a-z][a-z0-9_]*$/.test(table)) throw new Error(`Unexpected table name: ${table}`);
  return `"${table}"`;
}
