import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config';
import type { ServerApp } from './types';

export function openDb(file: string) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

export const db = openDb(path.join(config.DATA_DIR, 'hub.db'));

/** Runs each app's migrations/*.sql in name order, once. */
export function migrate(db: Database.Database, apps: Pick<ServerApp, 'id' | 'migrations'>[]) {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    app TEXT NOT NULL, name TEXT NOT NULL,
    ran_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (app, name))`);
  const done = db.prepare('SELECT 1 FROM _migrations WHERE app = ? AND name = ?');
  const record = db.prepare('INSERT INTO _migrations (app, name) VALUES (?, ?)');

  for (const app of apps) {
    if (!app.migrations) continue;
    const dir = fileURLToPath(app.migrations);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.get(app.id, file)) continue;
      db.transaction(() => {
        db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
        record.run(app.id, file);
      })();
      console.log(`migrated ${app.id}/${file}`);
    }
  }
}
