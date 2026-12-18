import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll } from 'vitest';

// Runs before each test file's imports, so server/config.ts sees these values.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-test-'));
Object.assign(process.env, {
  NODE_ENV: 'development',
  ALLOWED_USERS: 'me@test',
  DEV_USER: '',
  DATA_DIR: dataDir,
});

afterAll(() => fs.rmSync(dataDir, { recursive: true, force: true }));
