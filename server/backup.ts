// Daily snapshots of hub.db into DATA_DIR/backups, made by the hub itself. They guard against bad
// migrations and mistaken edits; they sit next to the live database, so they don't survive losing
// the disk.
import type Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const KEEP_DAYS = 14;
const CHECK_EVERY_MS = 60 * 60 * 1000;

/** Writes today's snapshot unless it exists, then deletes snapshots older than KEEP_DAYS. */
export async function snapshot(db: Database.Database, dir: string, now = new Date()) {
  fs.mkdirSync(dir, { recursive: true });
  const day = (d: Date) => d.toLocaleDateString('sv-SE'); // YYYY-MM-DD in local time
  const file = path.join(dir, `hub-${day(now)}.db`);
  if (!fs.existsSync(file)) {
    await db.backup(`${file}.partial`);
    fs.renameSync(`${file}.partial`, file);
    console.log(`backup: wrote ${file}`);
  }
  const oldest = day(new Date(now.getTime() - KEEP_DAYS * 24 * 60 * 60 * 1000));
  for (const f of fs.readdirSync(dir)) {
    const m = /^hub-(\d{4}-\d{2}-\d{2})\.db$/.exec(f);
    if (m && m[1] < oldest) fs.rmSync(path.join(dir, f));
  }
}

/** Snapshots now and then hourly, so a day is covered even if the hub restarts often. */
export function scheduleBackups(db: Database.Database, dir: string) {
  const run = () => snapshot(db, dir).catch((e) => console.error('backup failed:', e));
  run();
  setInterval(run, CHECK_EVERY_MS).unref();
}
