import { db } from "./lib/db";
import { readBackup, restoreBackup } from "./lib/backup";

// node dist/restore-backup.js <file>            checks a copy and shows what is in it
// node dist/restore-backup.js <file> --restore  puts it into the EMPTY database in DATABASE_URL
async function main() {
  const [file, flag] = process.argv.slice(2);
  if (!file) throw new Error("Give the path of the copy.");
  if (flag === "--restore") {
    const r = await restoreBackup(file);
    console.log(`Restored ${r.rows} rows from the copy of ${r.takenAt}.`);
    return;
  }
  const { header, rows } = await readBackup(file);
  console.log(`Copy of ${header.takenAt}. It is complete.`);
  for (const [table, list] of rows) console.log(`${String(list.length).padStart(7)}  ${table}`);
}

main()
  .catch((err: Error) => {
    process.exitCode = 1;
    console.error(err.message);
  })
  .finally(() => db.$disconnect());
