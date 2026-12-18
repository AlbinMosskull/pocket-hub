import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { ServerApp } from './types';

const root = fileURLToPath(new URL('../apps/', import.meta.url));

/** Every apps/<id>/server.ts, sorted by id. Adding or removing an app folder is all it takes. */
export const apps: ServerApp[] = await Promise.all(
  fs
    .readdirSync(root)
    .filter((id) => fs.existsSync(path.join(root, id, 'server.ts')))
    .sort()
    .map(async (id) => {
      const app = (await import(pathToFileURL(path.join(root, id, 'server.ts')).href)).default as ServerApp;
      if (app?.id !== id) throw new Error(`apps/${id}/server.ts must default-export an app with id '${id}'`);
      return app;
    }),
);
