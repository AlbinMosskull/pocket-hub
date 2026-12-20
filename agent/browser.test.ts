import fs from 'node:fs';
import { expect, it } from 'vitest';

// The images install Chromium for one playwright version; the library from package.json only finds
// a browser installed by its own version, so hub-screenshot and UI checks break if these drift.
it('installs the browser for the playwright version in package.json', () => {
  const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).devDependencies.playwright;
  for (const file of ['agent/Dockerfile', '.devcontainer/Dockerfile'])
    expect(fs.readFileSync(file, 'utf8'), file).toContain(`playwright@${version} install`);
});
