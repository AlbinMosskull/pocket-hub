import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';
import { snapshot } from './backup';
import { openDb } from './db';

vi.spyOn(console, 'log').mockImplementation(() => {});

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-backup-'));
  return () => fs.rmSync(dir, { recursive: true, force: true });
});

it("writes one readable snapshot per day and drops ones older than 14 days", async () => {
  const db = openDb(path.join(dir, 'hub.db'));
  db.exec("CREATE TABLE t (x); INSERT INTO t VALUES ('kept')");
  const backups = path.join(dir, 'backups');
  fs.mkdirSync(backups);
  for (const d of ['2026-11-06', '2026-11-07']) fs.writeFileSync(path.join(backups, `hub-${d}.db`), '');
  fs.writeFileSync(path.join(backups, 'notes.txt'), '');

  const now = new Date(2026, 10, 21, 12);
  await snapshot(db, backups, now);
  db.exec("INSERT INTO t VALUES ('later')");
  await snapshot(db, backups, now); // same day: leaves the first snapshot alone

  expect(fs.readdirSync(backups).sort()).toEqual(['hub-2026-11-07.db', 'hub-2026-11-21.db', 'notes.txt']);
  const copy = openDb(path.join(backups, 'hub-2026-11-21.db'));
  expect(copy.prepare('SELECT x FROM t').pluck().all()).toEqual(['kept']);
});
