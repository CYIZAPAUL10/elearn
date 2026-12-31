import { chmod, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import {
  FORMAT,
  SKIPPED_TABLES,
  backupName,
  oldCopies,
  parentsFirst,
  quoted,
  type Footer,
  type Header,
  type Reference,
} from "./backup-format";

const PAGE = 500;
const LIMITS = { timeout: 10 * 60_000, maxWait: 20_000 };
type Tx = Prisma.TransactionClient;

async function tableOrder(tx: Tx): Promise<string[]> {
  const tables = await tx.$queryRaw<{ name: string }[]>`
    SELECT c.relname::text AS name FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'`;
  const references = await tx.$queryRaw<Reference[]>`
    SELECT c.relname::text AS child, p.relname::text AS parent
    FROM pg_constraint k
    JOIN pg_class c ON c.oid = k.conrelid
    JOIN pg_class p ON p.oid = k.confrelid
    WHERE k.contype = 'f' AND k.connamespace = 'public'::regnamespace`;
  const wanted = tables.map((t) => t.name).filter((t) => !SKIPPED_TABLES.has(t));
  return parentsFirst(wanted, references);
}

async function appliedMigrations(tx: Tx): Promise<string[]> {
  const rows = await tx.$queryRaw<{ name: string }[]>`
    SELECT migration_name::text AS name FROM _prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`;
  return rows.map((r) => r.name);
}

/** Writes one complete copy of the database, reads it back to check it, then removes old copies. */
export async function takeBackup(dir: string, now = new Date()) {
  const counts: Record<string, number> = {};
  const lines: string[] = [];

  // One read-only view of the data, so nothing changes half-way through the copy.
  await db.$transaction(
    async (tx) => {
      const tables = await tableOrder(tx);
      const migrations = await appliedMigrations(tx);
      const header: Header = { format: FORMAT, takenAt: now.toISOString(), migrations, tables };
      lines.push(JSON.stringify(header));
      for (const table of tables) {
        counts[table] = 0;
        for (let from = 0; ; from += PAGE) {
          // ctid is the row's place on disk: a steady order inside this one view.
          const rows = await tx.$queryRawUnsafe<{ row: string }[]>(
            `SELECT to_jsonb(t)::text AS row FROM ${quoted(table)} t ORDER BY t.ctid LIMIT ${PAGE} OFFSET ${from}`,
          );
          for (const r of rows) lines.push(`{"t":${JSON.stringify(table)},"r":${r.row}}`);
          counts[table] += rows.length;
          if (rows.length < PAGE) break;
        }
      }
    },
    { ...LIMITS, isolationLevel: "RepeatableRead" },
  );
  const footer: Footer = { counts };
  lines.push(JSON.stringify(footer));

  // Only this hosting account may open the folder: the copies hold personal data.
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await chmod(dir, 0o700);
  const name = backupName(now);
  const partial = join(dir, `${name}.part`);
  await writeFile(partial, await promisify(gzip)(lines.join("\n")), { mode: 0o600 });
  await readBackup(partial);
  await rename(partial, join(dir, name));

  const old = oldCopies(await readdir(dir));
  for (const f of old) await rm(join(dir, f));
  const rows = Object.values(counts).reduce((a, b) => a + b, 0);
  return { name, rows, tables: Object.keys(counts).length, removed: old.length };
}

/** Reads a copy and refuses it when anything is missing. */
export async function readBackup(file: string) {
  const lines = (await promisify(gunzip)(await readFile(file))).toString("utf8").split("\n");
  const header = JSON.parse(lines[0] ?? "null") as Header | null;
  const footer = JSON.parse(lines.at(-1) ?? "null") as Footer | null;
  if (header?.format !== FORMAT || !footer?.counts) throw new Error("This is not a complete copy.");
  const start = '{"t":"';
  const rows = new Map<string, string[]>(header.tables.map((t) => [t, []]));
  for (const line of lines.slice(1, -1)) {
    const end = line.indexOf('","r":', start.length);
    const list = line.startsWith(start) ? rows.get(line.slice(start.length, end)) : undefined;
    if (!list) throw new Error("The copy has a line that cannot be read.");
    const row = line.slice(end + 6, -1);
    JSON.parse(row);
    list.push(row);
  }
  for (const [table, list] of rows) {
    if (list.length !== footer.counts[table]) throw new Error(`The copy is missing rows from ${table}.`);
  }
  return { header, rows };
}

/** Puts a copy into an EMPTY database with the same migrations. All of it, or nothing. */
export async function restoreBackup(file: string) {
  const { header, rows } = await readBackup(file);
  return db.$transaction(async (tx) => {
    const migrations = await appliedMigrations(tx);
    if (JSON.stringify(migrations) !== JSON.stringify(header.migrations)) {
      throw new Error("This database was made by a different version of the project than the copy.");
    }
    const tables = await tableOrder(tx);
    for (const table of tables) {
      const found = await tx.$queryRawUnsafe<unknown[]>(`SELECT 1 AS one FROM ${quoted(table)} LIMIT 1`);
      if (found.length > 0) throw new Error(`Refused: this database is not empty (${table} has rows).`);
    }
    let total = 0;
    for (const table of tables) {
      const list = rows.get(table) ?? [];
      for (let i = 0; i < list.length; i += PAGE) {
        const part = list.slice(i, i + PAGE);
        total += await tx.$executeRawUnsafe(
          `INSERT INTO ${quoted(table)} SELECT * FROM jsonb_populate_recordset(NULL::${quoted(table)}, $1::text::jsonb)`,
          `[${part.join(",")}]`,
        );
      }
    }
    return { takenAt: header.takenAt, rows: total };
  }, LIMITS);
}
