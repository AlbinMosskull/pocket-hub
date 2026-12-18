import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { migrate, openDb } from './db';

vi.spyOn(console, 'log').mockImplementation(() => {});

let dir: string;
const write = (name: string, sql: string) => fs.writeFileSync(path.join(dir, name), sql);
const app = () => ({ id: 'demo', migrations: pathToFileURL(dir + '/') });
const tables = (db: ReturnType<typeof openDb>) =>
  db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'demo_%' ORDER BY name")
    .pluck().all();

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-mig-'));
  return () => fs.rmSync(dir, { recursive: true, force: true });
});

describe('migrate', () => {
  it('runs files in name order, once each, and picks up new ones later', () => {
    const db = openDb(':memory:');
    write('002_b.sql', 'CREATE TABLE demo_b (a_id INTEGER REFERENCES demo_a(id));');
    write('001_a.sql', 'CREATE TABLE demo_a (id INTEGER PRIMARY KEY);');
    write('notes.txt', 'not sql');
    migrate(db, [app()]);
    migrate(db, [app()]); // would fail with "table exists" if re-run
    expect(tables(db)).toEqual(['demo_a', 'demo_b']);

    write('003_c.sql', 'CREATE TABLE demo_c (x);');
    migrate(db, [app()]);
    expect(tables(db)).toEqual(['demo_a', 'demo_b', 'demo_c']);
    expect(db.prepare('SELECT name FROM _migrations ORDER BY name').pluck().all())
      .toEqual(['001_a.sql', '002_b.sql', '003_c.sql']);
  });

  it('rolls back a failing migration completely and does not record it', () => {
    const db = openDb(':memory:');
    write('001_bad.sql', 'CREATE TABLE demo_ok (x); CREATE TABLE oops (;');
    expect(() => migrate(db, [app()])).toThrow();
    expect(tables(db)).toEqual([]);
    expect(db.prepare('SELECT count(*) FROM _migrations').pluck().get()).toBe(0);
  });

  it('skips apps without migrations', () => {
    const db = openDb(':memory:');
    expect(() => migrate(db, [{ id: 'none' }])).not.toThrow();
  });
});
